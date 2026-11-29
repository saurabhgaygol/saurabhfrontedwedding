import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ConfirmService } from '../../core/services/confirm.service';
import { LiveClip, LiveSwitchService } from '../../core/services/live-switch.service';
import { ToastService } from '../../core/services/toast.service';
import { DurationPipe } from '../../shared/pipes/format.pipes';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header/page-header.component';
import { VideoPlayerComponent } from '../../shared/ui/video-player/video-player.component';
import { tileBackground } from '../../shared/util/visuals';

type FitMode = 'contain' | 'cover' | 'fill';
const STORAGE_KEY = 'swm.live.streamUrl';
/** Full screen: the control bar hides after this many ms without mouse movement (same as the live player). 0 = always visible. */
const CONTROLS_HIDE_MS = 2800;

/**
 * Live monitor. The player itself (adaptive HLS up to 4K, quality menu, speed, full screen)
 * is the shared <app-video-player>. This page only adds the stream address and LED-wall picture
 * adjustments. Nothing is simulated: with no address it shows an empty state.
 */
@Component({
    selector: 'app-live',
    imports: [PageHeaderComponent, IconComponent, VideoPlayerComponent, DurationPipe],
    templateUrl: './live.component.html',
    styleUrl: './live.component.css',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiveComponent {
    private readonly toast = inject(ToastService);
    private readonly confirm = inject(ConfirmService);
    readonly sw = inject(LiveSwitchService);
    private readonly destroyRef = inject(DestroyRef);
    readonly player = viewChild.required(VideoPlayerComponent);
    private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');

    readonly draftUrl = signal(this.readSaved());
    readonly activeUrl = signal<string | null>(null);

    /** Adjust picture stays hidden until it is clicked. */
    readonly adjustOpen = signal(false);

    readonly fit = signal<FitMode>('contain');
    readonly brightness = signal(100);
    readonly contrast = signal(100);
    readonly filter = computed(() => `brightness(${this.brightness()}%) contrast(${this.contrast()}%)`);

    // ---- play another video during the live ----
    constructor() {
        const saved = this.draftUrl();
        if (saved) this.activeUrl.set(saved);
        void this.sw.load();
        this.destroyRef.onDestroy(() => clearTimeout(this.idleTimer));
    }

    /** Click on a video card. From the live it asks once; while a video plays, another click just switches. */
    async playClip(clip: LiveClip): Promise<void> {
        if (this.sw.busy() || this.sw.state().clipId === clip.id) return;
        if (this.sw.state().mode === 'LIVE') {
            const ok = await this.confirm.ask({
                title: 'Stop the live and play this video?',
                message: `Guests and the LED wall will see "${clip.name}". The live is not shown while it plays and comes back when the video ends.`,
                confirmLabel: 'Play video',
            });
            if (!ok) return;
        }
        await this.sw.play(clip.id);
    }

    async goLive(): Promise<void> {
        await this.sw.goLive();
        this.toast.success('Back to the live.');
    }

    /** True while the whole stage (the sample video preview) is full screen. */
    readonly stageFull = signal(false);
    /** Full screen: the control bar hides after a few seconds without the mouse moving, like the live player. */
    readonly controlsHidden = signal(false);
    private idleTimer: ReturnType<typeof setTimeout> | undefined;

    onStageFullscreen(): void {
        const on = document.fullscreenElement === this.stage().nativeElement;
        this.stageFull.set(on);
        if (on) this.wake();
        else clearTimeout(this.idleTimer);
    }

    /** Mouse moved in full screen: show the controls (and hide them again after CONTROLS_HIDE_MS while a video plays). */
    wake(): void {
        this.controlsHidden.set(false);
        clearTimeout(this.idleTimer);
        if (CONTROLS_HIDE_MS <= 0) return;
        this.idleTimer = setTimeout(() => {
            if (this.sw.state().mode === 'VIDEO') this.controlsHidden.set(true);
        }, CONTROLS_HIDE_MS);
    }

    togglePlay(): void {
        if (this.sw.state().mode === 'VIDEO') void this.sw.pause();
        else void this.sw.resume();
        this.wake();
    }

    skip(delta: number): void {
        void this.sw.seek(this.sw.state().positionSeconds + delta);
        this.wake();
    }

    seekTo(event: Event): void {
        const clip = this.sw.current();
        if (!clip) return;
        const pct = Number((event.target as HTMLInputElement).value);
        void this.sw.seek((pct / 100) * clip.durationSeconds);
        this.wake();
    }

    progressPercent(): number {
        const c = this.sw.current();
        return c ? (this.sw.state().positionSeconds / c.durationSeconds) * 100 : 0;
    }

    /** True while the sample video preview is on screen instead of the live. */
    readonly previewShown = computed(() => this.sw.isSample && this.sw.state().mode !== 'LIVE' && !!this.sw.current());

    /**
     * Full screen for the LED wall. Normally the player goes full screen on its own; while a sample video is
     * shown over it, the whole stage goes full screen so the chosen video is what the wall shows.
     */
    fullscreen(): void {
        if (!this.previewShown()) {
            this.player().toggleFullscreen();
            return;
        }
        const el = this.stage().nativeElement;
        if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
        else el.requestFullscreen?.().catch(() => undefined);
    }

    cover(seed: number): string {
        return tileBackground(seed);
    }

    connect(): void {
        const url = this.draftUrl().trim();
        if (!/^https?:\/\/\S+$/i.test(url)) {
            this.toast.error('Enter a full stream address starting with http:// or https://');
            return;
        }
        if (location.protocol === 'https:' && url.startsWith('http://')) {
            this.toast.error('This site is on HTTPS, so the browser blocks an http:// stream. Use an https:// address.');
            return;
        }
        try {
            localStorage.setItem(STORAGE_KEY, url);
        } catch {
            /* storage may be unavailable: the stream still plays */
        }
        if (this.activeUrl() === url) this.player().retry();
        else this.activeUrl.set(url);
    }

    disconnect(): void {
        this.activeUrl.set(null);
    }

    setQuality(value: string): void {
        this.player().setQuality(Number(value));
    }
    resetPicture(): void {
        this.brightness.set(100);
        this.contrast.set(100);
        this.fit.set('contain');
    }

    private readSaved(): string {
        try {
            return localStorage.getItem(STORAGE_KEY) ?? '';
        } catch {
            return '';
        }
    }
}