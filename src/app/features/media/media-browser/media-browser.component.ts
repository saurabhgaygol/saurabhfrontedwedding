import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  MediaFilter,
  MediaItem,
  MediaSort,
  MediaType,
  ModerationStatus,
  RejectReason,
} from '../../../core/models/models';
import { APP_CONFIG } from '../../../core/config/app-config';
import { ConfirmService } from '../../../core/services/confirm.service';
import { EventService } from '../../../core/services/event.service';
import { GuestService } from '../../../core/services/guest.service';
import { MediaService } from '../../../core/services/media.service';
import { ToastService } from '../../../core/services/toast.service';
import { WeddingService } from '../../../core/services/wedding.service';
import { DurationPipe, FileSizePipe, TimeAgoPipe } from '../../../shared/pipes/format.pipes';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { MediaTileComponent } from '../../../shared/ui/media-tile/media-tile.component';
import { MediaImportComponent } from '../media-import/media-import.component';
import { ModalComponent } from '../../../shared/ui/modal/modal.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header/page-header.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge/status-badge.component';
import { VideoPlayerComponent } from '../../../shared/ui/video-player/video-player.component';
import { tileAspect, tileBackground } from '../../../shared/util/visuals';

/**
 * Admin media browser. Used as the global "Media library" (/admin/media) and,
 * when an `id` is bound from the route, scoped to one wedding.
 * Grid uses thumbnails only, lazy images and incremental loading ("page size 24").
 */
@Component({
  selector: 'app-media-browser',
  imports: [
    PageHeaderComponent,
    IconComponent,
    MediaTileComponent,
    MediaImportComponent,
    ModalComponent,
    EmptyStateComponent,
    StatusBadgeComponent,
    VideoPlayerComponent,
    FileSizePipe,
    DurationPipe,
    TimeAgoPipe,
  ],
  templateUrl: './media-browser.component.html',
  styleUrl: './media-browser.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MediaBrowserComponent {
  private readonly media = inject(MediaService);
  private readonly weddings = inject(WeddingService);
  private readonly events = inject(EventService);
  private readonly guests = inject(GuestService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param :id when shown inside a wedding. */
  readonly id = input<string>();

  readonly ready = this.weddings.ready;
  readonly scopedWeddingId = computed(() => (this.id() ? Number(this.id()) : null));
  readonly scopedWedding = computed(() => {
    const id = this.scopedWeddingId();
    return id === null ? null : (this.weddings.byId(id) ?? null);
  });

  // ---- filters ----
  readonly weddingFilter = signal<number | null>(null);
  readonly eventFilter = signal<number | null>(null);
  readonly guestFilter = signal<number | null>(null);
  readonly typeFilter = signal<MediaType | null>(null);
  readonly moderationFilter = signal<ModerationStatus | null>(null);
  readonly rejectReasonFilter = signal<RejectReason | null>(null);
  readonly sort = signal<MediaSort>('NEWEST');
  readonly showTrash = signal(false);
  readonly importOpen = signal(false);
  readonly searchText = signal('');
  private readonly debouncedSearch = signal('');
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly limit = signal<number>(APP_CONFIG.galleryPageSize);

  readonly activeWeddingId = computed(() => this.scopedWeddingId() ?? this.weddingFilter());

  readonly filter = computed<MediaFilter>(() => ({
    weddingId: this.activeWeddingId(),
    eventId: this.eventFilter(),
    guestId: this.guestFilter(),
    type: this.typeFilter(),
    moderation: this.moderationFilter(),
    rejectReason: this.rejectReasonFilter(),
    search: this.debouncedSearch(),
    sort: this.sort(),
    showDeleted: this.showTrash(),
  }));

  readonly page = computed(() => this.media.page(this.filter(), this.limit()));
  readonly items = computed(() => this.page().items);

  readonly weddingOptions = computed(() => this.weddings.summaries());
  readonly eventOptions = computed(() => {
    const wid = this.activeWeddingId();
    return wid === null ? [] : this.events.forWedding(wid);
  });
  readonly guestOptions = computed(() => {
    const wid = this.activeWeddingId();
    return wid === null ? [] : this.guests.forWedding(wid).filter((g) => g.mediaCount > 0);
  });

  readonly activeFilterCount = computed(
    () =>
      [
        this.weddingFilter(),
        this.eventFilter(),
        this.guestFilter(),
        this.typeFilter(),
        this.moderationFilter(),
        this.debouncedSearch() || null,
      ].filter((v) => v !== null && v !== '').length,
  );

  // ---- selection ----
  readonly selectMode = signal(false);
  readonly selected = signal<ReadonlySet<number>>(new Set());
  readonly selectedCount = computed(() => this.selected().size);
  readonly busy = signal(false);

  // ---- lightbox ----
  readonly lightboxIndex = signal<number | null>(null);
  readonly current = computed<MediaItem | null>(() => {
    const i = this.lightboxIndex();
    return i === null ? null : (this.items()[i] ?? null);
  });
  readonly currentBackground = computed(() => tileBackground(this.current()?.seed ?? 0));

  private readonly sentinel = viewChild<ElementRef<HTMLElement>>('sentinel');

  constructor() {
    // Reset paging when filters change.
    effect(() => {
      this.filter();
      this.limit.set(APP_CONFIG.galleryPageSize);
    });

    // Reset dependent filters when the wedding changes.
    effect(() => {
      this.activeWeddingId();
      this.eventFilter.set(null);
      this.guestFilter.set(null);
    });

    // Infinite scroll via IntersectionObserver.
    effect((onCleanup) => {
      const el = this.sentinel()?.nativeElement;
      if (!el || typeof IntersectionObserver === 'undefined') return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) this.loadMore();
        },
        { rootMargin: '400px' },
      );
      observer.observe(el);
      onCleanup(() => observer.disconnect());
    });

    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
  }

  // ---- filter handlers ----
  onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchText.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.debouncedSearch.set(value), 250);
  }

  numberOrNull(event: Event): number | null {
    const v = (event.target as HTMLSelectElement).value;
    return v === '' ? null : Number(v);
  }

  /** Status dropdown: "REJECTED_BLUR" is a rejected photo with reason Blur. */
  setStatusFilter(value: string): void {
    if (value === 'REJECTED_BLUR') {
      this.moderationFilter.set('REJECTED');
      this.rejectReasonFilter.set('BLUR');
    } else {
      this.moderationFilter.set((value || null) as ModerationStatus | null);
      this.rejectReasonFilter.set(null);
    }
  }

  clearFilters(): void {
    this.weddingFilter.set(null);
    this.eventFilter.set(null);
    this.guestFilter.set(null);
    this.typeFilter.set(null);
    this.moderationFilter.set(null);
    this.rejectReasonFilter.set(null);
    this.searchText.set('');
    this.debouncedSearch.set('');
  }

  loadMore(): void {
    if (this.page().hasMore) this.limit.update((n) => n + APP_CONFIG.galleryPageSize);
  }

  // ---- selection ----
  toggleSelectMode(): void {
    this.selectMode.update((v) => !v);
    this.selected.set(new Set());
  }

  open(item: MediaItem, index: number): void {
    if (this.selectMode()) {
      this.toggleSelected(item.id);
    } else {
      this.lightboxIndex.set(index);
    }
  }

  toggleSelected(id: number): void {
    this.selected.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  selectAllLoaded(): void {
    this.selected.set(new Set(this.items().map((m) => m.id)));
  }

  clearSelection(): void {
    this.selected.set(new Set());
  }

  // ---- actions ----
  moderate(ids: number[], status: ModerationStatus): void {
    if (!ids.length) return;
    this.busy.set(true);
    this.media.moderate(ids, status).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(
          `${ids.length} ${ids.length === 1 ? 'item' : 'items'} ${status === 'APPROVED' ? 'approved' : status === 'REJECTED' ? 'rejected' : 'set to pending'}.`,
        );
        this.clearSelection();
      },
      error: () => {
        this.busy.set(false);
        this.toast.error('Could not update moderation status.');
      },
    });
  }

  async deleteItems(ids: number[]): Promise<void> {
    if (!ids.length) return;
    const ok = await this.confirm.ask({
      title: `Move ${ids.length} ${ids.length === 1 ? 'file' : 'files'} to trash?`,
      message: 'Files can be restored from the trash view. Nothing is permanently erased yet.',
      confirmLabel: 'Move to trash',
      danger: true,
    });
    if (!ok) return;
    this.busy.set(true);
    this.media.softDelete(ids).subscribe(() => {
      this.busy.set(false);
      this.toast.success('Moved to trash.');
      this.clearSelection();
      this.fixLightboxAfterRemoval();
    });
  }

  restoreItems(ids: number[]): void {
    if (!ids.length) return;
    this.busy.set(true);
    this.media.restore(ids).subscribe(() => {
      this.busy.set(false);
      this.toast.success('Restored.');
      this.clearSelection();
      this.fixLightboxAfterRemoval();
    });
  }

  downloadItems(ids: number[]): void {
    if (!ids.length) return;
    this.toast.info('Downloads will work once the backend can deliver the original files.');
  }

  // ---- lightbox ----
  closeLightbox(): void {
    this.lightboxIndex.set(null);
  }

  step(delta: number): void {
    const i = this.lightboxIndex();
    if (i === null) return;
    const next = i + delta;
    if (next < 0) return;
    if (next >= this.items().length) {
      this.loadMore();
      return;
    }
    this.lightboxIndex.set(next);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (this.lightboxIndex() === null) return;
    const target = event.target as HTMLElement;
    if (target.tagName === 'INPUT') return; // let the video seek/volume sliders work
    if (event.key === 'ArrowRight') this.step(1);
    else if (event.key === 'ArrowLeft') this.step(-1);
  }

  // ---- display helpers ----
  aspect(item: MediaItem): string {
    return tileAspect(item.seed);
  }

  eventName(id: number | null): string {
    if (id === null) return 'No event';
    return this.events.all().find((e) => e.id === id)?.name ?? 'Unknown event';
  }

  guestName(id: number | null): string {
    if (id === null) return 'Admin upload';
    return this.guests.byId(id)?.name ?? 'Unknown guest';
  }

  weddingName(id: number): string {
    return this.weddings.byId(id)?.name ?? '';
  }

  private fixLightboxAfterRemoval(): void {
    const i = this.lightboxIndex();
    if (i === null) return;
    if (this.items().length === 0) this.lightboxIndex.set(null);
    else if (i >= this.items().length) this.lightboxIndex.set(this.items().length - 1);
  }
}