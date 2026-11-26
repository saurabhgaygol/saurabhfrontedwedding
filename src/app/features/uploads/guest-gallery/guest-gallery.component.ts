import { ChangeDetectionStrategy, Component, HostListener, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_CONFIG } from '../../../core/config/app-config';
import { MediaItem, MediaType } from '../../../core/models/models';
import { EventService } from '../../../core/services/event.service';
import { GuestAccessService } from '../../../core/services/guest-access.service';
import { MediaService } from '../../../core/services/media.service';
import { ToastService } from '../../../core/services/toast.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { MediaTileComponent } from '../../../shared/ui/media-tile/media-tile.component';
import { ModalComponent } from '../../../shared/ui/modal/modal.component';
import { VideoPlayerComponent } from '../../../shared/ui/video-player/video-player.component';
import { tileAspect, tileBackground } from '../../../shared/util/visuals';
import { AccessStateComponent } from '../access-state/access-state.component';

type TypeFilter = 'ALL' | MediaType;

@Component({
  selector: 'app-guest-gallery',
  imports: [
    RouterLink,
    IconComponent,
    MediaTileComponent,
    ModalComponent,
    VideoPlayerComponent,
    EmptyStateComponent,
    AccessStateComponent,
  ],
  templateUrl: './guest-gallery.component.html',
  styleUrl: './guest-gallery.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuestGalleryComponent {
  private readonly access = inject(GuestAccessService);
  private readonly media = inject(MediaService);
  private readonly events = inject(EventService);
  private readonly toast = inject(ToastService);

  readonly slug = input.required<string>();
  readonly t = input<string>();

  readonly result = computed(() => this.access.resolve(this.slug(), this.t(), 'GALLERY'));
  readonly wedding = computed(() => this.result().wedding);
  readonly query = computed<Record<string, string>>(() => {
    const t = this.t();
    const q: Record<string, string> = {};
    if (t) q['t'] = t;
    return q;
  });

  readonly typeFilter = signal<TypeFilter>('ALL');
  readonly eventFilter = signal<number | null>(null);
  readonly limit = signal<number>(APP_CONFIG.galleryPageSize);

  readonly eventOptions = computed(() => {
    const w = this.wedding();
    return w ? this.events.forWedding(w.id) : [];
  });

  readonly all = computed(() => {
    const w = this.wedding();
    if (!w) return [];
    return this.media
      .approvedForWedding(w.id)
      .filter((m) => this.typeFilter() === 'ALL' || m.type === this.typeFilter())
      .filter((m) => this.eventFilter() === null || m.eventId === this.eventFilter());
  });

  readonly items = computed(() => this.all().slice(0, this.limit()));
  readonly hasMore = computed(() => this.all().length > this.limit());
  readonly canDownload = computed(() => {
    const r = this.result();
    return !!r.wedding?.allowGuestDownloads && (r.guest ? r.guest.canDownload : true);
  });

  readonly index = signal<number | null>(null);
  readonly current = computed<MediaItem | null>(() => {
    const i = this.index();
    return i === null ? null : (this.items()[i] ?? null);
  });
  readonly currentBackground = computed(() => tileBackground(this.current()?.seed ?? 0));

  aspect(m: MediaItem): string {
    return tileAspect(m.seed);
  }

  setType(value: TypeFilter): void {
    this.typeFilter.set(value);
    this.limit.set(APP_CONFIG.galleryPageSize);
  }

  setEvent(id: number | null): void {
    this.eventFilter.set(id);
    this.limit.set(APP_CONFIG.galleryPageSize);
  }

  loadMore(): void {
    this.limit.update((n) => n + APP_CONFIG.galleryPageSize);
  }

  step(delta: number): void {
    const i = this.index();
    if (i === null) return;
    const next = i + delta;
    if (next < 0) return;
    if (next >= this.items().length) {
      if (this.hasMore()) this.loadMore();
      return;
    }
    this.index.set(next);
  }

  download(): void {
    this.toast.info('Downloads will work once the backend can deliver the original files.');
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (this.index() === null) return;
    if ((event.target as HTMLElement).tagName === 'INPUT') return;
    if (event.key === 'ArrowRight') this.step(1);
    else if (event.key === 'ArrowLeft') this.step(-1);
  }
}
