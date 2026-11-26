import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GuestAccessService } from '../../../core/services/guest-access.service';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { tileBackground } from '../../../shared/util/visuals';
import { AccessStateComponent } from '../access-state/access-state.component';

@Component({
  selector: 'app-guest-landing',
  imports: [DatePipe, RouterLink, IconComponent, AccessStateComponent],
  templateUrl: './guest-landing.component.html',
  styleUrl: './guest-landing.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuestLandingComponent {
  private readonly access = inject(GuestAccessService);

  /** :slug route param */
  readonly slug = input.required<string>();
  /** ?t= guest access token */
  readonly t = input<string>();

  readonly result = computed(() => this.access.resolve(this.slug(), this.t(), 'VIEW'));
  readonly uploadAccess = computed(() => this.access.resolve(this.slug(), this.t(), 'UPLOAD'));
  readonly galleryAccess = computed(() => this.access.resolve(this.slug(), this.t(), 'GALLERY'));

  readonly query = computed<Record<string, string>>(() => {
    const t = this.t();
    const q: Record<string, string> = {};
    if (t) q['t'] = t;
    return q;
  });
  readonly background = computed(() => tileBackground(this.result().wedding?.coverSeed ?? 0));
  readonly canUpload = computed(() => this.uploadAccess().state === 'OK');
  readonly canViewGallery = computed(() => this.galleryAccess().state === 'OK');
  readonly guestName = computed(() => this.result().guest?.name.split(' ')[0] ?? null);
}
