import { Injectable, computed, signal } from '@angular/core';
import { Observable, defer, of, throwError, timer } from 'rxjs';
import { delay, mergeMap } from 'rxjs/operators';
import { AdminUser, Role } from '../models/models';

const STORAGE_KEY = 'swm.session';

/**
 * MOCK AUTH — development only.
 *
 * There is intentionally NO hardcoded password. In mock mode any well-formed
 * email with a password of 8+ characters signs in, so the UI flow can be
 * reviewed. The real implementation (backend phase) will call the Spring
 * Security endpoints, keep the access token in memory, and rely on an
 * httpOnly refresh cookie with rotation.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly _user = signal<AdminUser | null>(this.restore());

  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null);

  hasRole(...roles: Role[]): boolean {
    const u = this._user();
    return !!u && roles.includes(u.role);
  }

  login(email: string, password: string): Observable<AdminUser> {
    return timer(650).pipe(
      mergeMap(() => {
        if (password.length < 8) {
          return throwError(() => new Error('Incorrect email or password.'));
        }
        const name = email
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
        const user: AdminUser = { id: 1, name: name || 'Admin', email, role: 'SUPER_ADMIN' };
        this._user.set(user);
        this.persist(user);
        return of(user);
      }),
    );
  }

  logout(): void {
    this._user.set(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
  }

  requestPasswordReset(_email: string): Observable<void> {
    // Always succeeds to avoid revealing which emails exist.
    return defer(() => of(void 0)).pipe(delay(700));
  }

  resetPassword(_token: string, password: string): Observable<void> {
    if (password.length < 8) {
      return throwError(() => new Error('Password must be at least 8 characters.'));
    }
    return defer(() => of(void 0)).pipe(delay(700));
  }

  private persist(user: AdminUser): void {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    } catch {
      /* storage unavailable */
    }
  }

  private restore(): AdminUser | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AdminUser) : null;
    } catch {
      return null;
    }
  }
}
