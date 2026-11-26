import { Injectable, inject } from '@angular/core';
import { Observable, defer, of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { MockDbService } from '../mock/mock-db.service';
import { EventInput, WeddingEvent } from '../models/models';

@Injectable({ providedIn: 'root' })
export class EventService {
  private readonly db = inject(MockDbService);

  readonly all = this.db.events;

  forWedding(weddingId: number): WeddingEvent[] {
    return this.db
      .events()
      .filter((e) => e.weddingId === weddingId)
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  }

  create(weddingId: number, input: EventInput): Observable<WeddingEvent> {
    return defer(() => {
      const event: WeddingEvent = {
        ...input,
        weddingId,
        id: this.db.newId(),
        coverSeed: Math.floor(Math.random() * 1000),
      };
      this.db.events.update((list) => [...list, event]);
      return of(event);
    }).pipe(delay(300));
  }

  update(id: number, input: EventInput): Observable<void> {
    return defer(() => {
      this.db.events.update((list) => list.map((e) => (e.id === id ? { ...e, ...input } : e)));
      return of(void 0);
    }).pipe(delay(300));
  }

  remove(id: number): Observable<void> {
    return defer(() => {
      this.db.events.update((list) => list.filter((e) => e.id !== id));
      // Media keeps existing but loses its event assignment.
      this.db.media.update((list) => list.map((m) => (m.eventId === id ? { ...m, eventId: null } : m)));
      return of(void 0);
    }).pipe(delay(300));
  }
}
