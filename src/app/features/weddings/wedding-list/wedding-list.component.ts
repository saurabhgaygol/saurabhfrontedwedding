import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WeddingStatus } from '../../../core/models/models';
import { WeddingService } from '../../../core/services/wedding.service';
import { FileSizePipe } from '../../../shared/pipes/format.pipes';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header/page-header.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge/status-badge.component';
import { tileBackground } from '../../../shared/util/visuals';

type StatusFilter = 'ALL' | WeddingStatus;

@Component({
  selector: 'app-wedding-list',
  imports: [DatePipe, 
    RouterLink,
    PageHeaderComponent,
    IconComponent,
    StatusBadgeComponent,
    EmptyStateComponent,
    FileSizePipe,
  ],
  templateUrl: './wedding-list.component.html',
  styleUrl: './wedding-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeddingListComponent {
  private readonly weddings = inject(WeddingService);

  readonly ready = this.weddings.ready;
  readonly search = signal('');
  readonly status = signal<StatusFilter>('ALL');

  readonly filters: Array<{ value: StatusFilter; label: string }> = [
    { value: 'ALL', label: 'All' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'DRAFT', label: 'Draft' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'ARCHIVED', label: 'Archived' },
  ];

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const s = this.status();
    return this.weddings
      .summaries()
      .filter((w) => (s === 'ALL' ? w.status !== 'ARCHIVED' : w.status === s))
      .filter(
        (w) =>
          !q ||
          w.name.toLowerCase().includes(q) ||
          w.location.toLowerCase().includes(q) ||
          w.slug.includes(q),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  });

  readonly countFor = (value: StatusFilter): number => {
    const all = this.weddings.summaries();
    return value === 'ALL'
      ? all.filter((w) => w.status !== 'ARCHIVED').length
      : all.filter((w) => w.status === value).length;
  };

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  cover(seed: number): string {
    return tileBackground(seed);
  }
}
