import { Injectable, OnDestroy, computed, signal } from '@angular/core';
import { APP_CONFIG } from '../config/app-config';

/** Address of the live control. Read safely so the page still builds if app-config.ts has no liveSwitchUrl yet. */
const SWITCH_URL: string = (APP_CONFIG as unknown as { liveSwitchUrl?: string }).liveSwitchUrl ?? '';

export type ClipLocation = 'GPU' | 'SERVER_2';

export interface LiveClip {
    id: string;
    name: string;
    durationSeconds: number;
    /** Where the file is stored. A video that is on both servers is listed once, with both places. */
    locations: ClipLocation[];
    /** Placeholder colour seed until real thumbnails exist. */
    seed: number;
    thumbnailUrl?: string | null;
}

/** LIVE = guests see the live feed. VIDEO = a ready video is playing instead. HELD = that video is paused. */
export type SwitchMode = 'LIVE' | 'VIDEO' | 'HELD';

export interface SwitchState {
    mode: SwitchMode;
    clipId: string | null;
    positionSeconds: number;
}

const gpuSample = (id: number, name: string, d: number): LiveClip => ({ id: `sample-${id}`, name, durationSeconds: d, locations: ['GPU'], seed: id * 37 });
const SAMPLE_GPU: LiveClip[] = [
    gpuSample(1, 'Welcome video (sample)', 45),
    gpuSample(2, 'Couple story (sample)', 120),
    gpuSample(3, 'Sangeet highlights (sample)', 90),
    gpuSample(4, 'Haldi reel (sample)', 38),
    gpuSample(7, 'Baraat entry (sample)', 64),
    gpuSample(8, 'Varmala moment (sample)', 41),
    gpuSample(9, 'Pheras highlights (sample)', 150),
    gpuSample(10, 'Bride getting ready (sample)', 95),
    gpuSample(11, 'Groom entry (sample)', 58),
    gpuSample(12, 'Family blessings (sample)', 72),
    gpuSample(13, 'Cake cutting (sample)', 33),
    gpuSample(14, 'Couple portraits (sample)', 110),
    gpuSample(15, 'Dance floor (sample)', 85),
    gpuSample(16, 'Vidaai (sample)', 67),
];
/** Server 2 also holds 3 and 4 (the backup copy) plus two more: the gallery must show 3 and 4 only once. */
const SAMPLE_SERVER2: LiveClip[] = [
    { ...gpuSample(3, 'Sangeet highlights (sample)', 90), locations: ['SERVER_2'] },
    { ...gpuSample(4, 'Haldi reel (sample)', 38), locations: ['SERVER_2'] },
    { ...gpuSample(5, 'Mehendi teaser (sample)', 52), locations: ['SERVER_2'] },
    { ...gpuSample(6, 'Reception entry (sample)', 75), locations: ['SERVER_2'] },
    { ...gpuSample(17, 'Engagement ring (sample)', 29), locations: ['SERVER_2'] },
    { ...gpuSample(18, 'Cocktail night (sample)', 102), locations: ['SERVER_2'] },
    { ...gpuSample(19, 'Friends toast (sample)', 48), locations: ['SERVER_2'] },
    { ...gpuSample(20, 'Mandap decor (sample)', 36), locations: ['SERVER_2'] },
    { ...gpuSample(21, 'Mehendi designs (sample)', 54), locations: ['SERVER_2'] },
    { ...gpuSample(22, 'Pre-wedding shoot (sample)', 130), locations: ['SERVER_2'] },
    { ...gpuSample(23, 'Kids moments (sample)', 44), locations: ['SERVER_2'] },
    { ...gpuSample(24, 'Food and fun (sample)', 39), locations: ['SERVER_2'] },
    { ...gpuSample(25, 'Sunset couple (sample)', 61), locations: ['SERVER_2'] },
    { ...gpuSample(26, 'Thank you video (sample)', 27), locations: ['SERVER_2'] },
    { ...gpuSample(9, 'Pheras highlights (sample)', 150), locations: ['SERVER_2'] },
    { ...gpuSample(12, 'Family blessings (sample)', 72), locations: ['SERVER_2'] },
];

/** Same video on several servers = one card. Matched by id (the backend uses the file checksum as the id). */
export function mergeClips(lists: LiveClip[][]): LiveClip[] {
    const byId = new Map<string, LiveClip>();
    for (const c of lists.flat()) {
        const have = byId.get(c.id);
        if (!have) byId.set(c.id, { ...c, locations: [...new Set(c.locations)] });
        else have.locations = [...new Set([...have.locations, ...c.locations])];
    }
    return [...byId.values()];
}

/**
 * "Play another video during the live".
 * The live keeps coming from OBS; this only decides what the GPU server sends out as the program:
 * the live feed, or one of the ready videos (kept on the GPU server and Server 2) for a while. While a video
 * plays the live is not shown; when it ends the live comes back. Clicking another video replaces the playing one.
 * Backend phase: liveSwitchUrl points to Spring Boot, which tells the GPU server.
 *   GET  <url>/clips   -> [{id, name, durationSeconds, locations, seed, thumbnailUrl}]  (GPU + Server 2)
 *   GET  <url>/state   -> {mode, clipId, positionSeconds}
 *   POST <url>/play {clipId} | /pause | /resume | /live | /seek {positionSeconds}
 * With no address: preview mode simulates it with sample clips (labelled), otherwise the controls are off.
 */
@Injectable({ providedIn: 'root' })
export class LiveSwitchService implements OnDestroy {
    readonly clips = signal<LiveClip[]>([]);
    readonly state = signal<SwitchState>({ mode: 'LIVE', clipId: null, positionSeconds: 0 });
    readonly busy = signal(false);
    readonly error = signal<string | null>(null);

    readonly isSample = !SWITCH_URL && APP_CONFIG.mockApi;
    readonly available = !!SWITCH_URL || APP_CONFIG.mockApi;
    readonly current = computed(() => this.clips().find((c) => c.id === this.state().clipId) ?? null);

    private timer: ReturnType<typeof setInterval> | undefined;
    private poll: ReturnType<typeof setInterval> | undefined;

    async load(): Promise<void> {
        this.error.set(null);
        if (this.isSample) {
            this.clips.set(mergeClips([SAMPLE_GPU, SAMPLE_SERVER2]));
            return;
        }
        if (!this.available) return;
        try {
            this.clips.set(mergeClips([await this.get<LiveClip[]>('/clips')]));
            this.state.set(await this.get<SwitchState>('/state'));
            clearInterval(this.poll);
            this.poll = setInterval(() => void this.refreshState(), 3000);
        } catch {
            this.error.set('Could not reach the live control. Check the connection to the GPU server.');
        }
    }

    async play(clipId: string): Promise<void> {
        if (this.isSample) {
            this.state.set({ mode: 'VIDEO', clipId, positionSeconds: 0 });
            this.startClock();
            return;
        }
        await this.send('/play', { clipId });
    }

    async pause(): Promise<void> {
        if (this.isSample) {
            this.stopClock();
            this.state.update((s) => ({ ...s, mode: 'HELD' }));
            return;
        }
        await this.send('/pause');
    }

    async resume(): Promise<void> {
        if (this.isSample) {
            this.state.update((s) => ({ ...s, mode: 'VIDEO' }));
            this.startClock();
            return;
        }
        await this.send('/resume');
    }

    /** Jump inside the playing video (the seek bar in full screen). */
    async seek(positionSeconds: number): Promise<void> {
        const dur = this.current()?.durationSeconds ?? 0;
        const pos = Math.max(0, Math.min(Math.floor(positionSeconds), Math.max(dur - 1, 0)));
        if (this.isSample) {
            this.state.update((s) => ({ ...s, positionSeconds: pos }));
            return;
        }
        await this.send('/seek', { positionSeconds: pos });
    }

    async goLive(): Promise<void> {
        if (this.isSample) {
            this.stopClock();
            this.state.set({ mode: 'LIVE', clipId: null, positionSeconds: 0 });
            return;
        }
        await this.send('/live');
    }

    ngOnDestroy(): void {
        this.stopClock();
        clearInterval(this.poll);
    }

    private async refreshState(): Promise<void> {
        try {
            this.state.set(await this.get<SwitchState>('/state'));
        } catch {
            /* the next poll tries again */
        }
    }

    private async send(path: string, body?: object): Promise<void> {
        this.busy.set(true);
        this.error.set(null);
        try {
            const r = await fetch(SWITCH_URL + path, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: body ? JSON.stringify(body) : undefined,
            });
            if (!r.ok) throw new Error(String(r.status));
            await this.refreshState();
        } catch {
            this.error.set('The change did not go through. The guests still see what they saw before.');
        } finally {
            this.busy.set(false);
        }
    }

    private async get<T>(path: string): Promise<T> {
        const r = await fetch(SWITCH_URL + path);
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as T;
    }

    private startClock(): void {
        this.stopClock();
        this.timer = setInterval(() => {
            const s = this.state();
            const dur = this.current()?.durationSeconds ?? 0;
            if (s.mode !== 'VIDEO') return;
            if (s.positionSeconds + 1 >= dur) {
                this.stopClock();
                this.state.set({ mode: 'LIVE', clipId: null, positionSeconds: 0 });   // video over: the live comes back
            } else {
                this.state.set({ ...s, positionSeconds: s.positionSeconds + 1 });
            }
        }, 1000);
    }

    private stopClock(): void {
        clearInterval(this.timer);
        this.timer = undefined;
    }
}