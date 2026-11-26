import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MediaType } from '../../../core/models/models';
import { EventService } from '../../../core/services/event.service';
import { GuestAccessService } from '../../../core/services/guest-access.service';
import { SettingsService } from '../../../core/services/settings.service';
import { UploadContext, UploadQueueService } from '../../../core/services/upload-queue.service';
import { FileSizePipe } from '../../../shared/pipes/format.pipes';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { ProgressBarComponent } from '../../../shared/ui/progress-bar/progress-bar.component';
import { AccessStateComponent } from '../access-state/access-state.component';

@Component({
  selector: 'app-guest-upload',
  imports: [RouterLink, IconComponent, ProgressBarComponent, FileSizePipe, AccessStateComponent],
  templateUrl: './guest-upload.component.html',
  styleUrl: './guest-upload.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuestUploadComponent implements OnDestroy {
  private readonly access = inject(GuestAccessService);
  private readonly eventService = inject(EventService);
  private readonly settings = inject(SettingsService);
  readonly queue = inject(UploadQueueService);

  readonly slug = input.required<string>();
  readonly t = input<string>();

  readonly result = computed(() => this.access.resolve(this.slug(), this.t(), 'UPLOAD'));
  readonly wedding = computed(() => this.result().wedding);
  readonly query = computed<Record<string, string>>(() => {
    const t = this.t();
    const q: Record<string, string> = {};
    if (t) q['t'] = t;
    return q;
  });

  private readonly queueContext = computed<UploadContext | null>(
    () => {
      const r = this.result();
      if (r.state !== 'OK' || !r.wedding) return null;
      return {
        weddingId: r.wedding.id,
        guestId: r.guest?.id ?? null,
        requireModeration: r.wedding.requireModeration,
        allowVideo: r.wedding.allowVideoUploads,
      };
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  readonly events = computed(() => {
    const w = this.wedding();
    return w ? this.eventService.forWedding(w.id).filter((e) => e.uploadsEnabled) : [];
  });

  readonly selectedEventId = signal<number | null>(null);
  readonly dragging = signal(false);
  readonly rejected = signal<Array<{ name: string; reason: string }>>([]);

  readonly limits = this.settings.upload;
  readonly acceptAttr = computed(() => {
    const w = this.wedding();
    const types = [...this.settings.allowedPhotoTypes(), ...(w?.allowVideoUploads ? this.settings.allowedVideoTypes() : [])];
    return types.join(',') + ',.heic,.heif';
  });

  readonly items = this.queue.items;
  readonly visibleItems = computed(() => this.items().filter((i) => i.status !== 'REJECTED'));
  readonly allDone = computed(
    () => this.items().length > 0 && this.queue.activeCount() === 0 && this.queue.failedCount() === 0 && this.queue.completedCount() > 0,
  );

  constructor() {
    // Start every visit with an empty queue.
    this.queue.reset();

    // Configure the queue once access is granted. The context is compared by
    // value so unrelated data changes (e.g. a finished upload updating counters)
    // never re-trigger this and never wipe the queue.
    effect(() => {
      const ctx = this.queueContext();
      if (ctx) this.queue.configure(ctx);
    });

    // Preselect when there is only one event.
    effect(() => {
      const list = this.events();
      if (list.length === 1 && this.selectedEventId() === null) this.selectedEventId.set(list[0].id);
    });
  }

  ngOnDestroy(): void {
    this.queue.reset();
  }

  /** Warn before closing the tab while files are still uploading. */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.queue.activeCount() > 0) {
      event.preventDefault();
    }
  }

  onFilesPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.addFiles(files);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(): void {
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.addFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  private addFiles(files: File[]): void {
    if (!files.length) return;
    const res = this.queue.add(files, this.selectedEventId());
    this.rejected.set(res.rejected);
  }

  dismissRejected(): void {
    this.rejected.set([]);
  }

  iconFor(type: MediaType): 'camera' | 'film' {
    return type === 'PHOTO' ? 'camera' : 'film';
  }

  eventName(id: number | null): string {
    return this.events().find((e) => e.id === id)?.name ?? '';
  }
}
