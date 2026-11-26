import { Injectable, inject } from '@angular/core';
import { Observable, defer, of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { MockDbService } from '../mock/mock-db.service';
import { MediaFilter, MediaItem, ModerationStatus } from '../models/models';

export interface MediaPage {
  items: MediaItem[];
  total: number;
  hasMore: boolean;
}

@Injectable({ providedIn: 'root' })
export class MediaService {
  private readonly db = inject(MockDbService);

  readonly all = this.db.media;

  /**
   * Filtered, sorted, paged listing. The real API uses cursor-based paging;
   * here `limit` simply grows as the user presses "Load more" / scrolls.
   */
  page(filter: MediaFilter, limit: number): MediaPage {
    const q = filter.search?.trim().toLowerCase();
    let list = this.db.media().filter((m) => {
      if (m.deleted !== !!filter.showDeleted) return false;
      if (filter.weddingId != null && m.weddingId !== filter.weddingId) return false;
      if (filter.eventId != null && m.eventId !== filter.eventId) return false;
      if (filter.guestId != null && m.guestId !== filter.guestId) return false;
      if (filter.type && m.type !== filter.type) return false;
      if (filter.moderation && m.moderationStatus !== filter.moderation) return false;
      if (q && !m.fileName.toLowerCase().includes(q)) return false;
      return true;
    });

    switch (filter.sort ?? 'NEWEST') {
      case 'OLDEST':
        list = list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        break;
      case 'LARGEST':
        list = list.sort((a, b) => b.sizeBytes - a.sizeBytes);
        break;
      case 'NAME':
        list = list.sort((a, b) => a.fileName.localeCompare(b.fileName));
        break;
      default:
        list = list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    return { items: list.slice(0, limit), total: list.length, hasMore: list.length > limit };
  }

  /** Approved, completed media for public/guest galleries. */
  approvedForWedding(weddingId: number): MediaItem[] {
    return this.db
      .media()
      .filter(
        (m) =>
          m.weddingId === weddingId &&
          !m.deleted &&
          m.moderationStatus === 'APPROVED' &&
          m.uploadStatus === 'COMPLETED',
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  moderate(ids: number[], status: ModerationStatus): Observable<void> {
    return defer(() => {
      const set = new Set(ids);
      this.db.media.update((list) =>
        list.map((m) => (set.has(m.id) ? { ...m, moderationStatus: status } : m)),
      );
      return of(void 0);
    }).pipe(delay(250));
  }

  softDelete(ids: number[]): Observable<void> {
    return defer(() => {
      const set = new Set(ids);
      this.db.media.update((list) => list.map((m) => (set.has(m.id) ? { ...m, deleted: true } : m)));
      this.db.recountGuestMedia();
      return of(void 0);
    }).pipe(delay(250));
  }

  restore(ids: number[]): Observable<void> {
    return defer(() => {
      const set = new Set(ids);
      this.db.media.update((list) => list.map((m) => (set.has(m.id) ? { ...m, deleted: false } : m)));
      this.db.recountGuestMedia();
      return of(void 0);
    }).pipe(delay(250));
  }

  /** Adds an uploaded file's metadata (called by the upload queue on completion). */
  addUploaded(item: Omit<MediaItem, 'id' | 'createdAt' | 'deleted'>): MediaItem {
    const created: MediaItem = {
      ...item,
      id: this.db.newId(),
      createdAt: new Date().toISOString(),
      deleted: false,
    };
    this.db.media.update((list) => [created, ...list]);
    this.db.recountGuestMedia();
    return created;
  }
}
