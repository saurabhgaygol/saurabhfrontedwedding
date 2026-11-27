import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type HlsType from 'hls.js';
import { DurationPipe } from '../../pipes/format.pipes';
import { IconComponent } from '../icon/icon.component';

export interface QualityLevel {
  index: number;
  height: number;
  label: string;
  badge: string;
}
type Panel = 'main' | 'quality' | 'speed';
export type PlayerStatus = 'idle' | 'connecting' | 'live' | 'paused' | 'error';

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/**
 * Adaptive video player (YouTube / Netflix style).
 *
 * - HLS (.m3u8): the video arrives in small chunks (segments) and the player picks the best
 *   quality for the connection (Auto) up to 4K, or the viewer fixes a quality in the menu.
 *   Auto never downloads more pixels than the player can show, so a phone does not pull 4K.
 * - MP4 / WebM: plain progressive playback; the browser fetches it in pieces with HTTP Range.
 * - With no `src` it shows an honest "not available" state.
 */
@Component({
  selector: 'app-video-player',
  imports: [IconComponent, DurationPipe],
  templateUrl: './video-player.component.html',
  styleUrl: './video-player.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VideoPlayerComponent {
  readonly src = input<string | null>(null);
  readonly poster = input<string | null>(null);
  readonly background = input('#2b2620');
  /** Live stream: hides the seek bar and shows a LIVE badge. */
  readonly live = input(false);
  readonly autoplay = input(false);
  /** CSS object-fit for the picture (LED wall use). */
  readonly fit = input<'contain' | 'cover' | 'fill'>('contain');
  /** CSS filter string, e.g. "brightness(110%) contrast(105%)". */
  readonly filter = input('none');

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly shell = viewChild.required<ElementRef<HTMLElement>>('shell');
  private hls: HlsType | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private netRetried = false;

  readonly playing = signal(false);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly errorMsg = signal('');
  readonly currentTime = signal(0);
  readonly duration = signal(0);
  readonly bufferedEnd = signal(0);
  readonly volume = signal(1);
  readonly muted = signal(false);
  readonly isFullscreen = signal(false);
  readonly controlsVisible = signal(true);
  readonly pipSupported = typeof document !== 'undefined' && 'pictureInPictureEnabled' in document;

  readonly levels = signal<QualityLevel[]>([]);
  readonly selectedLevel = signal(-1); // -1 = Auto
  readonly playingHeight = signal(0);
  readonly resolution = signal('');
  readonly speed = signal(1);
  readonly menuOpen = signal(false);
  readonly panel = signal<Panel>('main');
  readonly showStats = signal(false);
  readonly bufferAhead = signal(0);
  readonly dropped = signal(0);
  readonly seekNote = signal('');

  readonly speeds = SPEEDS;
  readonly hasSource = computed(() => !!this.src());
  readonly isHls = computed(() => /\.m3u8(\?|#|$)/i.test(this.src() ?? ''));
  readonly levelsDesc = computed(() => [...this.levels()].sort((a, b) => b.height - a.height));
  readonly progressPercent = computed(() => (this.duration() > 0 ? (this.currentTime() / this.duration()) * 100 : 0));
  readonly bufferedPercent = computed(() => (this.duration() > 0 ? (this.bufferedEnd() / this.duration()) * 100 : 0));
  readonly qualityText = computed(() => {
    if (!this.isHls()) return 'Original';
    if (!this.levels().length) return 'Auto';
    const cur = this.playingHeight() ? `${this.playingHeight()}p` : '';
    if (this.selectedLevel() === -1) return cur ? `Auto (${cur})` : 'Auto';
    return this.levels().find((l) => l.index === this.selectedLevel())?.label ?? 'Auto';
  });
  readonly status = computed<PlayerStatus>(() => {
    if (!this.hasSource()) return 'idle';
    if (this.failed()) return 'error';
    if (this.loading()) return 'connecting';
    return this.playing() ? 'live' : 'paused';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.teardown();
      if (this.hideTimer) clearTimeout(this.hideTimer);
    });
    effect(() => {
      const src = this.src();
      const el = this.video();
      untracked(() => {
        this.resetState(!!src);
        if (src && el) void this.attach(src, el.nativeElement);
        else this.teardown();
      });
    });
  }

  /* ---------------- loading ---------------- */

  private resetState(hasSrc: boolean): void {
    this.playing.set(false);
    this.failed.set(false);
    this.errorMsg.set('');
    this.currentTime.set(0);
    this.duration.set(0);
    this.bufferedEnd.set(0);
    this.levels.set([]);
    this.selectedLevel.set(-1);
    this.playingHeight.set(0);
    this.resolution.set('');
    this.loading.set(hasSrc);
    this.netRetried = false;
  }

  private async attach(src: string, v: HTMLVideoElement): Promise<void> {
    this.teardown();
    v.playbackRate = this.speed();
    if (!/\.m3u8(\?|#|$)/i.test(src)) {
      v.src = src;
      this.autoStart(v);
      return;
    }
    const { default: Hls } = await import('hls.js');
    if (this.src() !== src) return; // source changed while loading the library
    if (Hls.isSupported()) {
      const live = this.live();
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: live,
        backBufferLength: live ? 30 : 90,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        capLevelToPlayerSize: true, // never fetch more pixels than the player can show
        abrEwmaDefaultEstimate: 2_500_000,
        startLevel: -1,
      });
      this.hls = hls;
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        this.levels.set(
          hls.levels.map((l, i) => ({
            index: i,
            height: l.height || 0,
            label: l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)} kbps`,
            badge: l.height >= 4320 ? '8K' : l.height >= 2160 ? '4K' : l.height >= 1440 ? '2K' : l.height >= 720 ? 'HD' : '',
          })),
        );
        this.autoStart(v);
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_e, d) => this.playingHeight.set(hls.levels[d.level]?.height ?? 0));
      hls.on(Hls.Events.ERROR, (_e, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.NETWORK_ERROR && !this.netRetried) {
          this.netRetried = true;
          hls.startLoad();
        } else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          this.fail('Could not load the stream. Check the address and that the video is available.');
        }
      });
      hls.loadSource(src);
      hls.attachMedia(v);
    } else if (v.canPlayType('application/vnd.apple.mpegurl')) {
      v.src = src; // Safari plays HLS natively and manages quality itself
      this.autoStart(v);
    } else {
      this.fail('This browser cannot play HLS video.');
    }
  }

  private autoStart(v: HTMLVideoElement): void {
    if (!this.autoplay()) {
      this.loading.set(false);
      return;
    }
    v.play().catch(() => {
      v.muted = true; // browsers allow muted autoplay
      v.play().catch(() => this.loading.set(false));
    });
  }

  private teardown(): void {
    this.hls?.destroy();
    this.hls = null;
    const v = this.video()?.nativeElement;
    if (v) {
      v.pause();
      v.removeAttribute('src');
      v.load();
    }
  }

  private fail(message: string): void {
    this.failed.set(true);
    this.errorMsg.set(message);
    this.loading.set(false);
  }

  retry(): void {
    const v = this.video()?.nativeElement;
    const s = this.src();
    if (!v || !s) return;
    this.resetState(true);
    void this.attach(s, v);
  }

  /* ---------------- video events ---------------- */

  onLoadedMetadata(): void {
    this.sync();
    this.loading.set(false);
  }
  onPlaying(): void {
    this.playing.set(true);
    this.loading.set(false);
    this.scheduleHide();
  }
  onPause(): void {
    this.playing.set(false);
    this.controlsVisible.set(true);
  }
  onVideoError(): void {
    if (this.hasSource() && !this.hls) this.fail('This video could not be played. Check the address and format.');
  }

  sync(): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    this.currentTime.set(v.currentTime);
    this.duration.set(isFinite(v.duration) ? v.duration : 0);
    this.volume.set(v.volume);
    this.muted.set(v.muted);
    if (v.videoWidth) this.resolution.set(`${v.videoWidth}×${v.videoHeight}`);
    const b = v.buffered;
    let end = 0;
    for (let i = 0; i < b.length; i++) if (b.start(i) <= v.currentTime + 0.5 && b.end(i) >= end) end = b.end(i);
    this.bufferedEnd.set(end);
    this.bufferAhead.set(Math.max(0, end - v.currentTime));
    this.dropped.set(v.getVideoPlaybackQuality?.().droppedVideoFrames ?? 0);
  }

  /* ---------------- controls ---------------- */

  toggle(): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    if (v.paused) v.play().catch(() => this.fail('Playback was blocked. Press play to try again.'));
    else v.pause();
  }

  seek(event: Event): void {
    const v = this.video()?.nativeElement;
    if (!v || !this.duration()) return;
    v.currentTime = (Number((event.target as HTMLInputElement).value) / 100) * this.duration();
  }

  skip(seconds: number): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    if (this.live() && seconds > 0) return;
    v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + seconds));
    this.seekNote.set(seconds > 0 ? `+${seconds}s` : `${seconds}s`);
    setTimeout(() => this.seekNote.set(''), 600);
  }

  goLive(): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    const target = this.hls?.liveSyncPosition ?? (v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0);
    if (target) v.currentTime = target;
    if (v.paused) this.toggle();
  }

  setVolume(event: Event): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    const value = Number((event.target as HTMLInputElement).value);
    v.volume = value;
    v.muted = value === 0;
  }

  toggleMute(): void {
    const v = this.video()?.nativeElement;
    if (v) v.muted = !v.muted;
  }

  setSpeed(rate: number): void {
    this.speed.set(rate);
    const v = this.video()?.nativeElement;
    if (v) v.playbackRate = rate;
    this.panel.set('main');
  }

  /** index -1 = Auto. Applies immediately, like the YouTube quality menu. */
  setQuality(index: number): void {
    this.selectedLevel.set(index);
    if (this.hls) this.hls.currentLevel = index;
    this.panel.set('main');
  }

  toggleMenu(): void {
    this.menuOpen.update((o) => !o);
    this.panel.set('main');
  }

  togglePip(): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    if (document.pictureInPictureElement) void document.exitPictureInPicture();
    else void v.requestPictureInPicture?.().catch(() => undefined);
  }

  toggleFullscreen(): void {
    const el = this.shell().nativeElement;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else el.requestFullscreen?.().catch(() => undefined);
  }

  onFullscreenChange(): void {
    this.isFullscreen.set(document.fullscreenElement === this.shell().nativeElement);
    this.controlsVisible.set(true);
    this.scheduleHide();
  }

  /** Double-click: left third = back 10 s, right third = forward 10 s, middle = full screen. */
  onSurfaceDblClick(e: MouseEvent): void {
    const w = (e.currentTarget as HTMLElement).clientWidth || 1;
    const x = e.offsetX / w;
    if (x < 0.33) this.skip(-10);
    else if (x > 0.67) this.skip(10);
    else this.toggleFullscreen();
  }

  onSurfaceClick(): void {
    if (this.menuOpen()) this.menuOpen.set(false);
    else this.toggle();
  }

  onPointerMove(): void {
    this.controlsVisible.set(true);
    this.scheduleHide();
  }

  private scheduleHide(): void {
    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => {
      if (this.playing() && !this.menuOpen()) this.controlsVisible.set(false);
    }, 2800);
  }

  onKey(e: KeyboardEvent): void {
    const v = this.video()?.nativeElement;
    if (!v || (e.target as HTMLElement).tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === ' ' || k === 'k' || k === 'K') { e.preventDefault(); this.toggle(); }
    else if (k === 'j' || k === 'J') this.skip(-10);
    else if (k === 'l' || k === 'L') this.skip(10);
    else if (k === 'ArrowRight') { e.preventDefault(); this.skip(5); }
    else if (k === 'ArrowLeft') { e.preventDefault(); this.skip(-5); }
    else if (k === 'ArrowUp') { e.preventDefault(); v.volume = Math.min(1, v.volume + 0.05); v.muted = false; }
    else if (k === 'ArrowDown') { e.preventDefault(); v.volume = Math.max(0, v.volume - 0.05); }
    else if (k === 'f' || k === 'F') this.toggleFullscreen();
    else if (k === 'm' || k === 'M') this.toggleMute();
    else if (k === 'i' || k === 'I') this.togglePip();
    else if (k === '>' || k === '.') this.setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(this.speed()) + 1)]);
    else if (k === '<' || k === ',') this.setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(this.speed()) - 1)]);
    else if (/^[0-9]$/.test(k) && !this.live() && this.duration()) v.currentTime = (Number(k) / 10) * this.duration();
    else return;
    this.onPointerMove();
  }
}