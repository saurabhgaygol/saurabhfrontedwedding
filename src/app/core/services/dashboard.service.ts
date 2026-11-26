import { Injectable, computed, inject } from '@angular/core';
import { MockDbService } from '../mock/mock-db.service';
import { DashboardStats, UploadDayPoint } from '../models/models';

/**
 * Dashboard numbers. In the real API these come from aggregation queries
 * (COUNT/SUM, cached in Redis) — never from loading media rows into memory.
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly db = inject(MockDbService);

  readonly ready = this.db.ready;
  readonly activities = this.db.activities;

  readonly stats = computed<DashboardStats>(() => {
    const weddings = this.db.weddings();
    const media = this.db.media().filter((m) => !m.deleted);
    return {
      totalWeddings: weddings.length,
      activeWeddings: weddings.filter((w) => w.status === 'ACTIVE').length,
      totalGuests: this.db.guests().filter((g) => g.status !== 'REVOKED').length,
      totalPhotos: media.filter((m) => m.type === 'PHOTO').length,
      totalVideos: media.filter((m) => m.type === 'VIDEO').length,
      storageBytes: media.reduce((sum, m) => sum + m.sizeBytes, 0),
      pendingModeration: media.filter((m) => m.moderationStatus === 'PENDING').length,
      failedUploads: media.filter((m) => m.uploadStatus === 'FAILED').length,
      processingJobs: this.db
        .jobs()
        .filter((j) => j.status === 'QUEUED' || j.status === 'RUNNING').length,
    };
  });

  /** Uploads per day for the last 14 days. */
  readonly uploadActivity = computed<UploadDayPoint[]>(() => {
    const days: UploadDayPoint[] = [];
    const buckets = new Map<string, UploadDayPoint>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const point: UploadDayPoint = {
        label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        photos: 0,
        videos: 0,
      };
      buckets.set(key, point);
      days.push(point);
    }
    for (const m of this.db.media()) {
      if (m.deleted) continue;
      const point = buckets.get(m.createdAt.slice(0, 10));
      if (!point) continue;
      if (m.type === 'PHOTO') point.photos++;
      else point.videos++;
    }
    return days;
  });
}
