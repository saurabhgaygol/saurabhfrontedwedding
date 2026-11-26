import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { BrandMarkComponent } from '../../../shared/ui/brand-mark/brand-mark.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { APP_CONFIG } from '../../../core/config/app-config';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, BrandMarkComponent, IconComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Bound from ?returnUrl= via withComponentInputBinding(). */
  readonly returnUrl = input<string>();

  readonly mockApi = APP_CONFIG.mockApi;
  readonly submitting = signal(false);
  readonly showPassword = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();

    this.auth.login(email.trim(), password).subscribe({
      next: () => {
        const target = this.safeReturnUrl(this.returnUrl());
        this.router.navigateByUrl(target);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
      },
    });
  }

  /** Only allow in-app admin paths — prevents open redirects. */
  private safeReturnUrl(url: string | undefined): string {
    return url && url.startsWith('/admin') && !url.startsWith('//') ? url : '/admin/dashboard';
  }
}
