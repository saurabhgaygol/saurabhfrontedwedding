import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { DurationPipe } from '../../pipes/format.pipes';
import { IconComponent } from '../icon/icon.component';

/**
 * Video player with custom controls: play/pause, seek, volume, fullscreen,
 * progress, loading and error states.
 *
 * It plays whatever URL it is given (progressive MP4 with HTTP Range today;
 * an HLS source can be plugged in later without changing the template).
 * With no `src` it shows an honest "not available" state.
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

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly shell = viewChild.required<ElementRef<HTMLElement>>('shell');

  readonly playing = signal(false);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly currentTime = signal(0);
  readonly duration = signal(0);
  readonly volume = signal(1);
  readonly muted = signal(false);
  readonly isFullscreen = signal(false);

  readonly hasSource = computed(() => !!this.src());
  readonly progressPercent = computed(() =>
    this.duration() > 0 ? (this.currentTime() / this.duration()) * 100 : 0,
  );

  constructor() {
    effect(() => {
      // Reset state whenever the source changes.
      this.src();
      this.playing.set(false);
      this.failed.set(false);
      this.currentTime.set(0);
      this.duration.set(0);
      this.loading.set(!!this.src());
    });
  }

  toggle(): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => this.failed.set(true));
    } else {
      v.pause();
    }
  }

  seek(event: Event): void {
    const v = this.video()?.nativeElement;
    if (!v || !this.duration()) return;
    const pct = Number((event.target as HTMLInputElement).value);
    v.currentTime = (pct / 100) * this.duration();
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

  toggleFullscreen(): void {
    const el = this.shell().nativeElement;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    } else {
      el.requestFullscreen?.().catch(() => undefined);
    }
  }

  onFullscreenChange(): void {
    this.isFullscreen.set(document.fullscreenElement === this.shell().nativeElement);
  }

  syncFromElement(): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    this.currentTime.set(v.currentTime);
    this.duration.set(isFinite(v.duration) ? v.duration : 0);
    this.volume.set(v.volume);
    this.muted.set(v.muted);
  }

  onKey(event: KeyboardEvent): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    if (event.key === ' ' || event.key === 'k') {
      event.preventDefault();
      this.toggle();
    } else if (event.key === 'ArrowRight') {
      v.currentTime = Math.min(v.duration || 0, v.currentTime + 5);
    } else if (event.key === 'ArrowLeft') {
      v.currentTime = Math.max(0, v.currentTime - 5);
    } else if (event.key === 'f') {
      this.toggleFullscreen();
    } else if (event.key === 'm') {
      this.toggleMute();
    }
  }
}
