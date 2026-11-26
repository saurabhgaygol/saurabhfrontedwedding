import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral' | 'gold';

const TONES: Record<string, { tone: Tone; label: string }> = {
  // wedding
  DRAFT: { tone: 'neutral', label: 'Draft' },
  ACTIVE: { tone: 'ok', label: 'Active' },
  COMPLETED: { tone: 'info', label: 'Completed' },
  ARCHIVED: { tone: 'neutral', label: 'Archived' },
  // moderation
  PENDING: { tone: 'warn', label: 'Pending' },
  APPROVED: { tone: 'ok', label: 'Approved' },
  REJECTED: { tone: 'danger', label: 'Rejected' },
  // upload / jobs
  PROCESSING: { tone: 'info', label: 'Processing' },
  FAILED: { tone: 'danger', label: 'Failed' },
  QUEUED: { tone: 'neutral', label: 'Queued' },
  RUNNING: { tone: 'gold', label: 'Running' },
  // guests
  INVITED: { tone: 'warn', label: 'Invited' },
  JOINED: { tone: 'ok', label: 'Joined' },
  REVOKED: { tone: 'danger', label: 'Revoked' },
  EXPIRED: { tone: 'danger', label: 'Expired' },
};

@Component({
  selector: 'app-status-badge',
  templateUrl: './status-badge.component.html',
  styleUrl: './status-badge.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadgeComponent {
  readonly status = input.required<string>();
  readonly info = computed(() => TONES[this.status()] ?? { tone: 'neutral' as Tone, label: this.status() });
}
