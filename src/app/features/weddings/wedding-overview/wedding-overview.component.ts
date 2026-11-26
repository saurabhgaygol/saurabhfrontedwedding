import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EventService } from '../../../core/services/event.service';
import { WeddingService } from '../../../core/services/wedding.service';
import { FileSizePipe } from '../../../shared/pipes/format.pipes';
import { StatCardComponent } from '../../../shared/ui/stat-card/stat-card.component';

const ACCESS_LABEL = {
  ANYONE_WITH_LINK: 'Anyone with the QR / link',
  PRIVATE_INVITE: 'Private invitation only',
  ADMIN_ONLY: 'Admin only',
} as const;

const GALLERY_LABEL = {
  GUESTS_ONLY: 'Guests only',
  ANYONE_WITH_LINK: 'Anyone with the link',
  ADMIN_ONLY: 'Admin only',
} as const;

@Component({
  selector: 'app-wedding-overview',
  imports: [DatePipe, RouterLink, StatCardComponent, FileSizePipe],
  templateUrl: './wedding-overview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeddingOverviewComponent {
  private readonly weddings = inject(WeddingService);
  private readonly eventService = inject(EventService);

  readonly id = input.required<string>();

  readonly wedding = computed(() => this.weddings.byId(Number(this.id())));
  readonly events = computed(() => this.eventService.forWedding(Number(this.id())));

  readonly accessLabel = computed(() => {
    const w = this.wedding();
    return w ? ACCESS_LABEL[w.accessMode] : '';
  });
  readonly galleryLabel = computed(() => {
    const w = this.wedding();
    return w ? GALLERY_LABEL[w.galleryVisibility] : '';
  });
}
