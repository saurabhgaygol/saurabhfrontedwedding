import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { BrandMarkComponent } from '../../shared/ui/brand-mark/brand-mark.component';

/** Minimal chrome for guests: no navigation into the admin area. */
@Component({
  selector: 'app-guest-layout',
  imports: [RouterOutlet, BrandMarkComponent],
  templateUrl: './guest-layout.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuestLayoutComponent {}
