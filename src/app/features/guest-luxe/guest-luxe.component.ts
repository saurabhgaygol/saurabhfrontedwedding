import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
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
    return this.sanitizer.bypassSecurityTrustResourceUrl(`guest-gallery/index.html?${query.toString()}`);
  });
}
