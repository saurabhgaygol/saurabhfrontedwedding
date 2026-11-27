import { Injectable, computed, signal } from '@angular/core';
import { Observable, defer, of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { Device } from '../models/models';

const minutesAgo = (m: number): string => new Date(Date.now() - m * 60 * 1000).toISOString();

/** A device counts as online if it was seen in the last 2 minutes. */
export const ONLINE_WINDOW_MS = 2 * 60 * 1000;

/**
 * Photographer phones and laptops that upload camera photos.
 * Mock data for now; the backend `devices` table will replace it.
 */
@Injectable({ providedIn: 'root' })
export class DeviceService {
    readonly devices = signal<Device[]>([
        { id: 1, name: 'Camera 1 · Phone', type: 'MOBILE', owner: 'Rahul', lastSeenAt: minutesAgo(0), queueCount: 0, uploadedToday: 412, eventName: 'Wedding', disabled: false },
        { id: 2, name: 'Camera 2 · Laptop', type: 'LAPTOP', owner: 'Amit', lastSeenAt: minutesAgo(1), queueCount: 120, uploadedToday: 655, eventName: 'Wedding', disabled: false },
        { id: 3, name: 'Camera 3 · Phone', type: 'MOBILE', owner: 'Neha', lastSeenAt: minutesAgo(45), queueCount: 18, uploadedToday: 230, eventName: 'Reception', disabled: false },
    ]);

    readonly onlineCount = computed(() => this.devices().filter((d) => this.isOnline(d)).length);
    readonly queueTotal = computed(() => this.devices().reduce((n, d) => n + d.queueCount, 0));
    readonly uploadedTodayTotal = computed(() => this.devices().reduce((n, d) => n + d.uploadedToday, 0));

    isOnline(d: Device): boolean {
        return !d.disabled && Date.now() - new Date(d.lastSeenAt).getTime() < ONLINE_WINDOW_MS;
    }

    setDisabled(id: number, disabled: boolean): Observable<void> {
        return defer(() => {
            this.devices.update((list) => list.map((d) => (d.id === id ? { ...d, disabled } : d)));
            return of(void 0);
        }).pipe(delay(250));
    }
}