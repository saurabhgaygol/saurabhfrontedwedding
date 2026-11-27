import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { SettingsService } from '../../core/services/settings.service';
import { WeddingService } from '../../core/services/wedding.service';
import { FileSizePipe, TimeAgoPipe } from '../../shared/pipes/format.pipes';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { IconName } from '../../shared/ui/icon/icons';
import { PageHeaderComponent } from '../../shared/ui/page-header/page-header.component';
import { StatCardComponent } from '../../shared/ui/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/ui/status-badge/status-badge.component';
import { tileBackground } from '../../shared/util/visuals';
import { ActivityItem } from '../../core/models/models';

interface Bar {
  x: number;
  photoY: number;
  photoH: number;
  videoY: number;
  videoH: number;
  label: string;
  showLabel: boolean;
  total: number;
}

const ACTIVITY_ICONS: Record<ActivityItem['kind'], IconName> = {
  UPLOAD: 'upload',
  GUEST: 'users',
  WEDDING: 'heart',
  MODERATION: 'shield',
  JOB: 'sparkles',
  ALERT: 'alert',
};

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe,
    RouterLink,
    PageHeaderComponent,
    StatCardComponent,
    IconComponent,
    EmptyStateComponent,
    StatusBadgeComponent,
    FileSizePipe,
    TimeAgoPipe,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  private readonly dashboard = inject(DashboardService);
  private readonly weddings = inject(WeddingService);
  private readonly auth = inject(AuthService);
  private readonly settings = inject(SettingsService);

  readonly ready = this.dashboard.ready;
  readonly stats = this.dashboard.stats;
  readonly activities = this.dashboard.activities;

  /** Server 1 disk level and backup state, shown on the Storage card. */
  private readonly server1Percent = computed(() => {
    const d = this.settings.disks().find((x) => x.id === 'server1');
    return d ? Math.round((d.usedGb / d.totalGb) * 100) : 0;
  });
  readonly storageHint = computed(
    () => `Server 1 disk ${this.server1Percent()}% · backup ${this.settings.backup().verifiedPercent}%`,
  );
  readonly storageTone = computed<'neutral' | 'warn' | 'danger'>(() => {
    const p = this.server1Percent();
    const c = this.settings.cleanup();
    if (p >= c.urgentPercent) return 'danger';
    if (p >= c.warnPercent || this.settings.backup().verifiedPercent < 95) return 'warn';
    return 'neutral';
  });

  readonly firstName = computed(() => (this.auth.user()?.name ?? '').split(' ')[0] || 'there');

  readonly activeWeddings = computed(() =>
    this.weddings
      .summaries()
      .filter((w) => w.status === 'ACTIVE')
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4),
  );

  // ---- Upload activity chart (hand-built SVG: no chart library needed) ----
  readonly chartWidth = 640;
  readonly chartHeight = 260;
  private readonly padLeft = 8;
  private readonly padBottom = 26;
  private readonly padTop = 10;

  readonly bars = computed<Bar[]>(() => {
    const data = this.dashboard.uploadActivity();
    const max = Math.max(1, ...data.map((d) => d.photos + d.videos));
    const plotH = this.chartHeight - this.padBottom - this.padTop;
    const slot = (this.chartWidth - this.padLeft * 2) / data.length;
    const barW = Math.min(28, slot * 0.58);
    const baseY = this.chartHeight - this.padBottom;

    return data.map((d, i) => {
      const photoH = (d.photos / max) * plotH;
      const videoH = (d.videos / max) * plotH;
      return {
        x: this.padLeft + i * slot + (slot - barW) / 2,
        photoH,
        photoY: baseY - photoH,
        videoH,
        videoY: baseY - photoH - videoH,
        label: d.label,
        showLabel: i % 2 === 0 || data.length < 8,
        total: d.photos + d.videos,
      };
    });
  });

  readonly barWidth = computed(() => {
    const slot = (this.chartWidth - this.padLeft * 2) / Math.max(1, this.dashboard.uploadActivity().length);
    return Math.min(28, slot * 0.58);
  });

  readonly chartBaseline = this.chartHeight - this.padBottom;

  readonly totalRecentUploads = computed(() =>
    this.dashboard.uploadActivity().reduce((s, d) => s + d.photos + d.videos, 0),
  );

  activityIcon(kind: ActivityItem['kind']): IconName {
    return ACTIVITY_ICONS[kind];
  }

  cover(seed: number): string {
    return tileBackground(seed);
  }
}