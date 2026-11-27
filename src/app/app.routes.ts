import { Routes } from '@angular/router';
import { authGuard, guestOnlyGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'admin/dashboard' },

  /* ---------- Authentication ---------- */
  {
    path: 'login',
    canActivate: [guestOnlyGuard],
    title: 'Sign in · Saurabh Wedding Media',
    loadComponent: () => import('./features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'forgot-password',
    title: 'Forgot password · Saurabh Wedding Media',
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password.component').then((m) => m.ForgotPasswordComponent),
  },
  {
    path: 'reset-password',
    title: 'Reset password · Saurabh Wedding Media',
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password.component').then((m) => m.ResetPasswordComponent),
  },

  /* ---------- Admin area ---------- */
  {
    path: 'admin',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layouts/admin-layout/admin-layout.component').then((m) => m.AdminLayoutComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: 'Dashboard · Saurabh Wedding Media',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'live',
        title: 'Live · Saurabh Wedding Media',
        loadComponent: () => import('./features/live/live.component').then((m) => m.LiveComponent),
      },
      {
        path: 'weddings',
        title: 'Weddings · Saurabh Wedding Media',
        loadComponent: () =>
          import('./features/weddings/wedding-list/wedding-list.component').then((m) => m.WeddingListComponent),
      },
      {
        path: 'weddings/new',
        title: 'New wedding · Saurabh Wedding Media',
        loadComponent: () =>
          import('./features/weddings/wedding-form/wedding-form.component').then((m) => m.WeddingFormComponent),
      },
      {
        path: 'weddings/:id/edit',
        title: 'Edit wedding · Saurabh Wedding Media',
        loadComponent: () =>
          import('./features/weddings/wedding-form/wedding-form.component').then((m) => m.WeddingFormComponent),
      },
      {
        path: 'weddings/:id',
        loadComponent: () =>
          import('./features/weddings/wedding-detail/wedding-detail.component').then(
            (m) => m.WeddingDetailComponent,
          ),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'overview' },
          {
            path: 'overview',
            title: 'Wedding overview · Saurabh Wedding Media',
            loadComponent: () =>
              import('./features/weddings/wedding-overview/wedding-overview.component').then(
                (m) => m.WeddingOverviewComponent,
              ),
          },
          {
            path: 'events',
            title: 'Events · Saurabh Wedding Media',
            loadComponent: () =>
              import('./features/events/event-list/event-list.component').then((m) => m.EventListComponent),
          },
          {
            path: 'guests',
            title: 'Guests · Saurabh Wedding Media',
            loadComponent: () =>
              import('./features/guests/guest-list/guest-list.component').then((m) => m.GuestListComponent),
          },
          {
            path: 'media',
            title: 'Wedding media · Saurabh Wedding Media',
            loadComponent: () =>
              import('./features/media/media-browser/media-browser.component').then(
                (m) => m.MediaBrowserComponent,
              ),
          },
          {
            path: 'access',
            title: 'QR & access · Saurabh Wedding Media',
            loadComponent: () =>
              import('./features/weddings/wedding-access/wedding-access.component').then(
                (m) => m.WeddingAccessComponent,
              ),
          },
        ],
      },
      {
        path: 'media',
        title: 'Media library · Saurabh Wedding Media',
        loadComponent: () =>
          import('./features/media/media-browser/media-browser.component').then((m) => m.MediaBrowserComponent),
      },
      {
        path: 'devices',
        title: 'Devices · Saurabh Wedding Media',
        loadComponent: () => import('./features/devices/devices.component').then((m) => m.DevicesComponent),
      },
      {
        path: 'video-studio',
        title: 'Video Studio · Saurabh Wedding Media',
        loadComponent: () =>
          import('./features/video-studio/video-studio.component').then((m) => m.VideoStudioComponent),
      },
      {
        path: 'settings',
        title: 'Settings · Saurabh Wedding Media',
        loadComponent: () => import('./features/settings/settings.component').then((m) => m.SettingsComponent),
      },
    ],
  },

  /* ---------- Guest-facing (the ONLY public pages) ---------- */
  {
    path: 'w/:slug',
    pathMatch: 'full',
    title: 'Saurabh Wedding Media',
    loadComponent: () => import('./features/guest-luxe/guest-luxe.component').then((m) => m.GuestLuxeComponent),
  },
  {
    path: 'w/:slug/gallery',
    title: 'Wedding gallery',
    loadComponent: () => import('./features/guest-luxe/guest-luxe.component').then((m) => m.GuestLuxeComponent),
  },
  {
    path: '**',
    title: 'Page not found',
    loadComponent: () =>
      import('./features/not-found/not-found.component').then((m) => m.NotFoundComponent),
  },
];