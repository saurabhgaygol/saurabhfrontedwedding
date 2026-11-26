import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { SettingsService, UploadSettings } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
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
  imports: [ReactiveFormsModule, PageHeaderComponent, IconComponent],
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

  readonly uploadForm = this.fb.nonNullable.group({
    maxPhotoMb: [this.settings.upload().maxPhotoMb, [Validators.required, Validators.min(1), Validators.max(500)]],
    maxVideoGb: [this.settings.upload().maxVideoGb, [Validators.required, Validators.min(0.1), Validators.max(50)]],
    chunkSizeMb: [this.settings.upload().chunkSizeMb, [Validators.required, Validators.min(1), Validators.max(64)]],
    allowHeic: [this.settings.upload().allowHeic],
    allowMkv: [this.settings.upload().allowMkv],
  });

  readonly passwordForm = this.fb.nonNullable.group({
    current: ['', [Validators.required]],
    next: ['', [Validators.required, Validators.minLength(8)]],
  });

  saveUpload(): void {
    if (this.uploadForm.invalid) {
      this.uploadForm.markAllAsTouched();
      return;
    }
    const value: UploadSettings = this.uploadForm.getRawValue();
    this.settings.update(value);
    this.toast.success('Upload limits saved. The server will enforce them again on every upload.');
  }

  savePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    this.toast.info('Password change will work once the backend is connected.');
    this.passwordForm.reset();
  }
}
