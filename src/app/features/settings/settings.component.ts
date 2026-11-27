import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { DiskInfo, SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
import { TimeAgoPipe } from '../../shared/pipes/format.pipes';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header/page-header.component';

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: 'Super admin',
  ADMIN: 'Admin',
  WEDDING_MANAGER: 'Wedding manager',
  MODERATOR: 'Moderator',
  GUEST: 'Guest',
};

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, PageHeaderComponent, IconComponent, TimeAgoPipe],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
  private readonly fb = inject(FormBuilder);
  private readonly settings = inject(SettingsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly user = this.auth.user;
  readonly roleLabel = computed(() => ROLE_LABEL[this.user()?.role ?? ''] ?? '');
  readonly adapters = this.settings.storageAdapters;

  // ---- disk, backup and cleanup ----
  readonly disks = this.settings.disks;
  readonly backup = this.settings.backup;
  readonly cleanupSaved = this.settings.cleanup;

  readonly cleanupForm = this.fb.nonNullable.group(
    {
      keepDays: [this.settings.cleanup().keepDays, [Validators.required, Validators.min(1), Validators.max(3650)]],
      warnPercent: [this.settings.cleanup().warnPercent, [Validators.required, Validators.min(50), Validators.max(99)]],
      urgentPercent: [this.settings.cleanup().urgentPercent, [Validators.required, Validators.min(50), Validators.max(99)]],
      cleanupPercent: [this.settings.cleanup().cleanupPercent, [Validators.required, Validators.min(50), Validators.max(99)]],
    },
    {
      validators: [
        (c: AbstractControl): ValidationErrors | null => {
          const v = c.getRawValue() as { warnPercent: number; urgentPercent: number; cleanupPercent: number };
          return v.warnPercent < v.urgentPercent && v.urgentPercent < v.cleanupPercent ? null : { order: true };
        },
      ],
    },
  );

  readonly alertsForm = this.fb.nonNullable.group({
    whatsapp: [this.settings.alerts().whatsapp, [Validators.maxLength(20)]],
    telegram: [this.settings.alerts().telegram, [Validators.maxLength(40)]],
    email: [this.settings.alerts().email, [Validators.email]],
  });

  percent(d: DiskInfo): number {
    return Math.round((d.usedGb / d.totalGb) * 100);
  }

  /** Bar colour and label for a disk level, using the saved thresholds. */
  level(d: DiskInfo): { label: string; tone: 'ok' | 'warn' | 'danger' } {
    const p = this.percent(d);
    const c = this.cleanupSaved();
    if (p >= c.cleanupPercent) return { label: 'Moving old originals', tone: 'danger' };
    if (p >= c.urgentPercent) return { label: 'Urgent', tone: 'danger' };
    if (p >= c.warnPercent) return { label: 'Getting full', tone: 'warn' };
    return { label: 'Healthy', tone: 'ok' };
  }

  saveCleanup(): void {
    if (this.cleanupForm.invalid) {
      this.cleanupForm.markAllAsTouched();
      return;
    }
    this.settings.updateCleanup(this.cleanupForm.getRawValue());
    this.toast.success('Cleanup rules saved.');
  }

  saveAlerts(): void {
    if (this.alertsForm.invalid) {
      this.alertsForm.markAllAsTouched();
      return;
    }
    this.settings.updateAlerts(this.alertsForm.getRawValue());
    this.toast.success('Alert settings saved.');
  }

  readonly passwordForm = this.fb.nonNullable.group({
    current: ['', [Validators.required]],
    next: ['', [Validators.required, Validators.minLength(8)]],
  });

  savePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    this.toast.info('Password change will work once the backend is connected.');
    this.passwordForm.reset();
  }
}