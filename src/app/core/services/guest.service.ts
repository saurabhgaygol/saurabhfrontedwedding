import { Injectable, inject } from '@angular/core';
import { Observable, defer, of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { MockDbService } from '../mock/mock-db.service';
import { Guest, GuestInput } from '../models/models';
import { randomToken } from '../../shared/util/helpers';

export interface ImportResult {
  added: number;
  skipped: number;
}

@Injectable({ providedIn: 'root' })
export class GuestService {
  private readonly db = inject(MockDbService);

  readonly all = this.db.guests;

  forWedding(weddingId: number): Guest[] {
    return this.db.guests().filter((g) => g.weddingId === weddingId);
  }

  byId(id: number): Guest | undefined {
    return this.db.guests().find((g) => g.id === id);
  }

  /** Validates a guest token the way the backend will: random token, per wedding, with expiry. */
  validateToken(weddingId: number, token: string): 'VALID' | 'EXPIRED' | 'INVALID' {
    const guest = this.db.guests().find((g) => g.weddingId === weddingId && g.accessToken === token);
    if (!guest || guest.status === 'REVOKED') return 'INVALID';
    if (guest.expiresAt && new Date(guest.expiresAt).getTime() < Date.now()) return 'EXPIRED';
    return 'VALID';
  }

  create(weddingId: number, input: GuestInput): Observable<Guest> {
    return defer(() => {
      const guest: Guest = {
        ...input,
        id: this.db.newId(),
        weddingId,
        accessToken: randomToken(),
        status: 'INVITED',
        mediaCount: 0,
        lastUploadAt: null,
      };
      this.db.guests.update((list) => [guest, ...list]);
      this.db.pushActivity('GUEST', `${guest.name} was added as a guest`, weddingId);
      return of(guest);
    }).pipe(delay(300));
  }

  update(id: number, input: GuestInput): Observable<void> {
    return defer(() => {
      this.db.guests.update((list) => list.map((g) => (g.id === id ? { ...g, ...input } : g)));
      return of(void 0);
    }).pipe(delay(300));
  }

  /** Issues a fresh token and invalidates the previous link. */
  regenerateToken(id: number): Observable<void> {
    return defer(() => {
      this.db.guests.update((list) =>
        list.map((g) => (g.id === id ? { ...g, accessToken: randomToken(), status: 'INVITED' } : g)),
      );
      return of(void 0);
    }).pipe(delay(250));
  }

  remove(id: number): Observable<void> {
    return defer(() => {
      this.db.guests.update((list) => list.map((g) => (g.id === id ? { ...g, status: 'REVOKED' } : g)));
      return of(void 0);
    }).pipe(delay(250));
  }

  importMany(weddingId: number, rows: GuestInput[]): Observable<ImportResult> {
    return defer(() => {
      const existing = new Set(
        this.db
          .guests()
          .filter((g) => g.weddingId === weddingId)
          .map((g) => g.email.toLowerCase()),
      );
      let added = 0;
      let skipped = 0;
      const created: Guest[] = [];
      for (const row of rows) {
        const email = row.email.trim().toLowerCase();
        if (email && existing.has(email)) {
          skipped++;
          continue;
        }
        if (email) existing.add(email);
        created.push({
          ...row,
          id: this.db.newId(),
          weddingId,
          accessToken: randomToken(),
          status: 'INVITED',
          mediaCount: 0,
          lastUploadAt: null,
        });
        added++;
      }
      this.db.guests.update((list) => [...created, ...list]);
      if (added) this.db.pushActivity('GUEST', `${added} guests imported from CSV`, weddingId);
      return of({ added, skipped });
    }).pipe(delay(500));
  }
}
