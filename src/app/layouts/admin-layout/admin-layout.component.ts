import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { APP_CONFIG } from '../../core/config/app-config';
import { AuthService } from '../../core/services/auth.service';
import { BrandMarkComponent } from '../../shared/ui/brand-mark/brand-mark.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { IconName } from '../../shared/ui/icon/icons';

interface NavItem {
  label: string;
  path: string;
  icon: IconName;
  badge?: string;
}

@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, BrandMarkComponent],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminLayoutComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly mockApi = APP_CONFIG.mockApi;
  readonly user = this.auth.user;
  readonly drawerOpen = signal(false);
  readonly userMenuOpen = signal(false);

  readonly initials = computed(() =>
    (this.user()?.name ?? 'A')
      .split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  );

  readonly nav: NavItem[] = [
    { label: 'Dashboard', path: '/admin/dashboard', icon: 'dashboard' },
    { label: 'Live', path: '/admin/live', icon: 'video' },
    { label: 'Weddings', path: '/admin/weddings', icon: 'heart' },
    { label: 'Media library', path: '/admin/media', icon: 'image' },
    { label: 'Devices', path: '/admin/devices', icon: 'camera' },
    { label: 'Video Studio', path: '/admin/video-studio', icon: 'sparkles', badge: 'Soon' },
    { label: 'Settings', path: '/admin/settings', icon: 'settings' },
  ];

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.drawerOpen.set(false);
        this.userMenuOpen.set(false);
      });
  }

  logout(): void {
    this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}