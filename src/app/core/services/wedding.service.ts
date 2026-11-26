import { Injectable, computed, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { delay } from 'rxjs/operators';
import { MockDbService } from '../mock/mock-db.service';
import { Wedding, WeddingInput, WeddingStatus, WeddingSummary } from '../models/models';

@Injectable({ providedIn: 'root' })
export class WeddingService {
  private readonly db = inject(MockDbService);

  /** True once the first (simulated) load finished. */
  readonly ready = this.db.ready;

  /** Weddings with aggregated counters (computed server-side in the real API). */
  readonly summaries = computed<WeddingSummary[]>(() => {
    const guests = this.db.guests();
    const media = this.db.media();
    return this.db.weddings().map((w) => {
      const wm = media.filter((m) => m.weddingId === w.id && !m.deleted);
      return {
        ...w,
        guestCount: guests.filter((g) => g.weddingId === w.id && g.status !== 'REVOKED').length,
        photoCount: wm.filter((m) => m.type === 'PHOTO').length,
        videoCount: wm.filter((m) => m.type === 'VIDEO').length,
        storageBytes: wm.reduce((sum, m) => sum + m.sizeBytes, 0),
        pendingCount: wm.filter((m) => m.moderationStatus === 'PENDING').length,
      };
    });
  });

  byId(id: number): WeddingSummary | undefined {
    return this.summaries().find((w) => w.id === id);
  }

  bySlug(slug: string): WeddingSummary | undefined {
    return this.summaries().find((w) => w.slug === slug);
  }

  slugAvailable(slug: string, exceptId?: number | null): boolean {
    return !this.db.weddings().some((w) => w.slug === slug && w.id !== exceptId);
  }

  create(input: WeddingInput): Observable<Wedding> {
    return defer(() => {
      if (!this.slugAvailable(input.slug)) {
        return throwError(() => new Error('This wedding URL is already taken.'));
      }
      const wedding: Wedding = {
        ...input,
        id: this.db.newId(),
        coverSeed: Math.floor(Math.random() * 1000),
        createdAt: new Date().toISOString(),
      };
      this.db.weddings.update((list) => [wedding, ...list]);
      this.db.pushActivity('WEDDING', `${wedding.name} was created`, wedding.id);
      return of(wedding);
    }).pipe(delay(450));
  }

  update(id: number, input: WeddingInput): Observable<Wedding> {
    return defer(() => {
      if (!this.slugAvailable(input.slug, id)) {
        return throwError(() => new Error('This wedding URL is already taken.'));
      }
      let updated: Wedding | undefined;
      this.db.weddings.update((list) =>
        list.map((w) => {
          if (w.id !== id) return w;
          updated = { ...w, ...input };
          return updated;
        }),
      );
      return updated ? of(updated) : throwError(() => new Error('Wedding not found.'));
    }).pipe(delay(450));
  }

  setStatus(id: number, status: WeddingStatus): Observable<void> {
    return defer(() => {
      this.db.weddings.update((list) => list.map((w) => (w.id === id ? { ...w, status } : w)));
      const w = this.db.weddings().find((x) => x.id === id);
      if (w) this.db.pushActivity('WEDDING', `${w.name} marked ${status.toLowerCase()}`, id);
      return of(void 0);
    }).pipe(delay(250));
  }
}
