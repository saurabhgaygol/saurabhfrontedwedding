import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header/page-header.component';
import { VideoPlayerComponent } from '../../shared/ui/video-player/video-player.component';

type FitMode = 'contain' | 'cover' | 'fill';
const STORAGE_KEY = 'swm.live.streamUrl';

/**
 * Live monitor. The player itself (adaptive HLS up to 4K, quality menu, speed, full screen)
 * is the shared <app-video-player>. This page only adds the stream address and LED-wall picture
 * adjustments. Nothing is simulated: with no address it shows an empty state.
 */
@Component({
    selector: 'app-live',
    imports: [PageHeaderComponent, IconComponent, VideoPlayerComponent],
    templateUrl: './live.component.html',
    styleUrl: './live.component.css',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiveComponent {
    private readonly toast = inject(ToastService);
    readonly player = viewChild.required(VideoPlayerComponent);

    readonly draftUrl = signal(this.readSaved());
    readonly activeUrl = signal<string | null>(null);

    readonly fit = signal<FitMode>('contain');
    readonly brightness = signal(100);
    readonly contrast = signal(100);
    readonly filter = computed(() => `brightness(${this.brightness()}%) contrast(${this.contrast()}%)`);

    constructor() {
        const saved = this.draftUrl();
        if (saved) this.activeUrl.set(saved);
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