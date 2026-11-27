import { DatePipe } from '@angular/common';
import { Observable } from 'rxjs';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EventInput, PublishMode, WeddingEvent } from '../../../core/models/models';
import { ConfirmService } from '../../../core/services/confirm.service';
import { EventService } from '../../../core/services/event.service';
import { MediaService } from '../../../core/services/media.service';
import { ToastService } from '../../../core/services/toast.service';
import { WeddingService } from '../../../core/services/wedding.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { ModalComponent } from '../../../shared/ui/modal/modal.component';
import { tileBackground } from '../../../shared/util/visuals';

@Component({
  selector: 'app-event-list',
  imports: [DatePipe, ReactiveFormsModule, IconComponent, ModalComponent, EmptyStateComponent],
  templateUrl: './event-list.component.html',
  styleUrl: './event-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventListComponent {
  private readonly fb = inject(FormBuilder);
  private readonly events = inject(EventService);
  private readonly weddings = inject(WeddingService);
  private readonly media = inject(MediaService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  readonly id = input.required<string>();

  readonly weddingId = computed(() => Number(this.id()));
  readonly wedding = computed(() => this.weddings.byId(this.weddingId()));
  readonly list = computed(() => this.events.forWedding(this.weddingId()));

  readonly mediaCounts = computed(() => {
    const map = new Map<number, number>();
    for (const m of this.media.all()) {
      if (m.eventId && !m.deleted) map.set(m.eventId, (map.get(m.eventId) ?? 0) + 1);
    }
    return map;
  });

  readonly dialogOpen = signal(false);
  readonly editing = signal<WeddingEvent | null>(null);
  readonly saving = signal(false);

  readonly suggestions = ['Engagement', 'Haldi', 'Mehendi', 'Sangeet', 'Wedding', 'Reception'];

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    date: ['', [Validators.required]],
    startTime: ['10:00', [Validators.required]],
    location: ['', [Validators.maxLength(200)]],
    description: ['', [Validators.maxLength(400)]],
    uploadsEnabled: [true],
    publishMode: ['AUTO' as PublishMode],
  });

  openCreate(): void {
    this.editing.set(null);
    this.form.reset({
      name: '',
      date: this.wedding()?.date ?? '',
      startTime: '10:00',
      location: this.wedding()?.location ?? '',
      description: '',
      uploadsEnabled: true,
      publishMode: 'AUTO',
    });
    this.dialogOpen.set(true);
  }

  openEdit(event: WeddingEvent): void {
    this.editing.set(event);
    this.form.reset({
      name: event.name,
      date: event.date,
      startTime: event.startTime,
      location: event.location,
      description: event.description,
      uploadsEnabled: event.uploadsEnabled,
      publishMode: event.publishMode ?? 'AUTO',
    });
    this.dialogOpen.set(true);
  }

  closeDialog(): void {
    if (this.saving()) return;
    this.dialogOpen.set(false);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const value: EventInput = { ...this.form.getRawValue(), weddingId: this.weddingId() };
    const editing = this.editing();
    const request$: Observable<unknown> = editing
      ? this.events.update(editing.id, value)
      : this.events.create(this.weddingId(), value);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.dialogOpen.set(false);
        this.toast.success(editing ? 'Event updated.' : 'Event added.');
      },
      error: () => {
        this.saving.set(false);
        this.toast.error('Could not save the event. Please try again.');
      },
    });
  }

  async remove(event: WeddingEvent): Promise<void> {
    const count = this.mediaCounts().get(event.id) ?? 0;
    const ok = await this.confirm.ask({
      title: `Delete "${event.name}"?`,
      message: count
        ? `${count} uploaded files are tagged with this event. They will be kept but will no longer belong to an event.`
        : 'This event has no uploads yet.',
      confirmLabel: 'Delete event',
      danger: true,
    });
    if (!ok) return;
    this.events.remove(event.id).subscribe({
      next: () => this.toast.success('Event deleted.'),
      error: () => this.toast.error('Could not delete the event.'),
    });
  }

  cover(seed: number): string {
    return tileBackground(seed);
  }
}