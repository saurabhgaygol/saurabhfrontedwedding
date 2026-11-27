import { DatePipe, DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { APP_CONFIG } from '../../core/config/app-config';
import { GuestAccessService } from '../../core/services/guest-access.service';
import { AccessStateComponent } from '../uploads/access-state/access-state.component';

/**
 * Public guest page ("Wedding Live Stream", face scan and the personal gallery).
 * The luxe design is a self-contained page served from /guest-gallery/ and shown
 * full-screen, so it renders exactly as designed and its styles never leak into
 * the admin app. Access rules are still checked here before the page is shown.
 */
@Component({
  selector: 'app-guest-luxe',
  imports: [AccessStateComponent],
  providers: [DatePipe],
  templateUrl: './guest-luxe.component.html',
  styleUrl: './guest-luxe.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuestLuxeComponent {
  private readonly access = inject(GuestAccessService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly datePipe = inject(DatePipe);
  private readonly doc = inject(DOCUMENT);

  readonly slug = input.required<string>();
  readonly t = input<string>();

  readonly result = computed(() => this.access.resolve(this.slug(), this.t(), 'GALLERY'));

  /** Same-origin URL only; names and date are encoded into the query string. */
  readonly frameUrl = computed<SafeResourceUrl | null>(() => {
    const w = this.result().wedding;
    if (this.result().state !== 'OK' || !w) return null;

    const parts = w.name.split('&').map((p) => p.trim()).filter(Boolean);
    const names = parts.length === 2 ? parts : [w.groomName, w.brideName];
    const city = w.location.split(',').pop()?.trim() ?? '';
    const date = this.datePipe.transform(w.date, 'd MMMM y') ?? '';
    const dateLine = city ? `${date} · ${city}` : date;

    const query = new URLSearchParams({ names: names.join(','), date: dateLine });
    // real live stream (HLS): the page follows the server's quality limit by itself
    const live = APP_CONFIG.liveBaseUrl;
    if (live) {
      query.set('live', `${live}/${this.slug()}/guest.m3u8`);
      query.set('tier', `${live}/tier.json`);
    }
    // while there is no live: random past recordings of THIS wedding (Server 3 keeps them per wedding)
    if (live) query.set('standby', `${live}/standby/${this.slug()}/list.json`);
    // live server full: ready videos from Server 1 (so Server 3 gets no extra load)
    if (live && APP_CONFIG.overflowBaseUrl && APP_CONFIG.overflowCount > 0) {
      const files = Array.from({ length: APP_CONFIG.overflowCount }, (_, i) => `${APP_CONFIG.overflowBaseUrl}/${i + 1}.mp4`);
      query.set('overflow', files.join(','));
    }
    // Testing only (mock mode): ?live=<guest.m3u8 url>&tier=<tier.json url> on this page's own address.
    // Never read in the real app, so nobody can swap the stream through a link.
    if (APP_CONFIG.mockApi) {
      const own = new URLSearchParams(this.doc.location.search);
      for (const k of ['live', 'tier']) {
        const v = own.get(k);
        if (v) query.set(k, v);
      }
    }
    return this.sanitizer.bypassSecurityTrustResourceUrl(`guest-gallery/index.html?${query.toString()}`);
  });
}