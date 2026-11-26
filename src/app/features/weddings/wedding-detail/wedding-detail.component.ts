import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { WeddingStatus } from '../../../core/models/models';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { WeddingService } from '../../../core/services/wedding.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { IconName } from '../../../shared/ui/icon/icons';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge/status-badge.component';
import { tileBackground } from '../../../shared/util/visuals';

interface Tab {
  label: string;
  path: string;
  icon: IconName;
}

interface StatusAction {
  label: string;
  status: WeddingStatus;
  danger?: boolean;
  confirm?: string;
}

@Component({
  selector: 'app-wedding-detail',
  imports: [DatePipe, 
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconComponent,
    StatusBadgeComponent,
    EmptyStateComponent,
  ],
  templateUrl: './wedding-detail.component.html',
  styleUrl: './wedding-detail.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeddingDetailComponent {
  private readonly weddings = inject(WeddingService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  /** Route param :id */
  readonly id = input.required<string>();

  readonly ready = this.weddings.ready;
  readonly menuOpen = signal(false);
  readonly busy = signal(false);

  readonly wedding = computed(() => this.weddings.byId(Number(this.id())));
  readonly cover = computed(() => tileBackground(this.wedding()?.coverSeed ?? 0));

  readonly tabs: Tab[] = [
    { label: 'Overview', path: 'overview', icon: 'dashboard' },
    { label: 'Events', path: 'events', icon: 'calendar' },
    { label: 'Guests', path: 'guests', icon: 'users' },
    { label: 'Media', path: 'media', icon: 'image' },
    { label: 'QR & access', path: 'access', icon: 'qr' },
  ];

  readonly actions = computed<StatusAction[]>(() => {
    switch (this.wedding()?.status) {
      case 'DRAFT':
        return [{ label: 'Activate wedding', status: 'ACTIVE' }, { label: 'Archive', status: 'ARCHIVED', danger: true, confirm: 'Archived weddings stop accepting guest uploads.' }];
      case 'ACTIVE':
        return [{ label: 'Mark as completed', status: 'COMPLETED', confirm: 'Guests will no longer be able to upload.' }, { label: 'Move to draft', status: 'DRAFT' }, { label: 'Archive', status: 'ARCHIVED', danger: true, confirm: 'Archived weddings stop accepting guest uploads.' }];
      case 'COMPLETED':
        return [{ label: 'Re-activate', status: 'ACTIVE' }, { label: 'Archive', status: 'ARCHIVED', danger: true, confirm: 'Archived weddings stop accepting guest uploads.' }];
      case 'ARCHIVED':
        return [{ label: 'Restore as draft', status: 'DRAFT' }];
      default:
        return [];
    }
  });

  async runAction(action: StatusAction): Promise<void> {
    const w = this.wedding();
    if (!w) return;
    this.menuOpen.set(false);

    if (action.confirm) {
      const ok = await this.confirm.ask({
        title: `${action.label}?`,
        message: action.confirm,
        confirmLabel: action.label,
        danger: action.danger,
      });
      if (!ok) return;
    }

    this.busy.set(true);
    this.weddings.setStatus(w.id, action.status).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(`${w.name} is now ${action.status.toLowerCase()}.`);
      },
      error: () => {
        this.busy.set(false);
        this.toast.error('Could not change the status. Please try again.');
      },
    });
  }
}
