import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { APP_CONFIG } from '../../../core/config/app-config';

/** Wordmark: gold monogram + serif name. Reused by admin, auth and guest layouts. */
@Component({
  selector: 'app-brand-mark',
  templateUrl: './brand-mark.component.html',
  styleUrl: './brand-mark.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandMarkComponent {
  readonly compact = input(false);
  readonly light = input(false);
  readonly brand = APP_CONFIG.brandName;
}
