import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AccessMode, BlurLevel, GalleryVisibility, WeddingInput, WeddingStatus } from '../../../core/models/models';
import { ToastService } from '../../../core/services/toast.service';
import { WeddingService } from '../../../core/services/wedding.service';
import { APP_CONFIG } from '../../../core/config/app-config';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header/page-header.component';
import { SLUG_PATTERN, slugify } from '../../../shared/util/helpers';

interface Choice<T> {
  value: T;
  label: string;
  description: string;
}

@Component({
  selector: 'app-wedding-form',
  imports: [ReactiveFormsModule, RouterLink, PageHeaderComponent, IconComponent],
  templateUrl: './wedding-form.component.html',
  styleUrl: './wedding-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeddingFormComponent {
  private readonly fb = inject(FormBuilder);
  private readonly weddings = inject(WeddingService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Route param `:id` (undefined when creating). */
  readonly id = input<string>();

  readonly weddingId = computed(() => (this.id() ? Number(this.id()) : null));
  readonly isEdit = computed(() => this.weddingId() !== null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notFound = signal(false);
  readonly coverPreview = signal<string | null>(null);
  readonly baseUrl = APP_CONFIG.publicBaseUrl;

  /** Once the user edits the URL by hand we stop auto-generating it. */
  private slugTouched = false;
  private loadedForId: number | null | undefined;

  readonly accessModes: Choice<AccessMode>[] = [
    { value: 'ANYONE_WITH_LINK', label: 'Anyone with the QR / link', description: 'Guests scan the QR code and can upload straight away.' },
    { value: 'PRIVATE_INVITE', label: 'Private invitation only', description: 'Only guests you add receive a personal access link.' },
    { value: 'ADMIN_ONLY', label: 'Admin only', description: 'Guests cannot open the wedding page. Use for drafts.' },
  ];

  readonly galleryModes: Choice<GalleryVisibility>[] = [
    { value: 'GUESTS_ONLY', label: 'Guests only', description: 'Approved photos are visible to invited guests.' },
    { value: 'ANYONE_WITH_LINK', label: 'Anyone with the link', description: 'Approved photos are visible to anyone who has the link.' },
    { value: 'ADMIN_ONLY', label: 'Admin only', description: 'Gallery stays private to your team.' },
  ];

  readonly blurLevels: Choice<BlurLevel>[] = [
    { value: 'LOW', label: 'Low (recommended)', description: 'Only very blurry photos are rejected. Slightly soft photos are kept.' },
    { value: 'MEDIUM', label: 'Medium', description: 'Rejects clearly blurry photos.' },
    { value: 'HIGH', label: 'High', description: 'Rejects anything that is not sharp. Some good photos may be rejected.' },
  ];

  readonly statuses: Array<{ value: WeddingStatus; label: string }> = [
    { value: 'DRAFT', label: 'Draft' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'ARCHIVED', label: 'Archived' },
  ];

  readonly form = this.fb.nonNullable.group({
    groomName: ['', [Validators.required, Validators.maxLength(60)]],
    brideName: ['', [Validators.required, Validators.maxLength(60)]],
    name: ['', [Validators.required, Validators.maxLength(120)]],
    date: ['', [Validators.required]],
    location: ['', [Validators.required, Validators.maxLength(200)]],
    description: ['', [Validators.maxLength(600)]],
    slug: ['', [Validators.required, Validators.pattern(SLUG_PATTERN), Validators.minLength(3), Validators.maxLength(60)]],
    status: ['DRAFT' as WeddingStatus],
    accessMode: ['ANYONE_WITH_LINK' as AccessMode],
    galleryVisibility: ['GUESTS_ONLY' as GalleryVisibility],
    allowGuestUploads: [true],
    allowVideoUploads: [true],
    requireModeration: [true],
    allowGuestDownloads: [true],
    blurLevel: ['LOW' as BlurLevel],
    protectFromCleanup: [false],
  }, { validators: [(c: AbstractControl) => this.slugAvailableValidator(c)] });

  readonly slugValue = signal('');

  constructor() {
    // Load the wedding when editing.
    effect(() => {
      const id = this.weddingId();
      if (this.weddings.ready() === false || id === this.loadedForId) return;
      this.loadedForId = id;
      if (id === null) return;
      const w = this.weddings.byId(id);
      if (!w) {
        this.notFound.set(true);
        return;
      }
      this.slugTouched = true;
      this.coverPreview.set(w.coverUrl ?? null);
      this.form.patchValue({ ...w });
      this.slugValue.set(w.slug);
    });

    // Auto-generate name + slug from the couple's names (create mode only).
    const g = this.form.controls.groomName;
    const b = this.form.controls.brideName;
    const sync = () => {
      if (this.isEdit()) return;
      const groom = g.value.trim();
      const bride = b.value.trim();
      if (groom && bride) {
        this.form.controls.name.setValue(`${groom} & ${bride}`, { emitEvent: false });
        if (!this.slugTouched) this.setSlug(slugify(`${groom}-${bride}`));
      }
    };
    g.valueChanges.pipe(takeUntilDestroyed()).subscribe(sync);
    b.valueChanges.pipe(takeUntilDestroyed()).subscribe(sync);
    this.form.controls.slug.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.slugValue.set(v));
  }

  onSlugInput(): void {
    this.slugTouched = true;
  }

  regenerateSlug(): void {
    const { groomName, brideName } = this.form.getRawValue();
    this.slugTouched = false;
    this.setSlug(slugify(`${groomName}-${brideName}`));
  }

  onCoverSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.toast.error('Please choose an image file for the cover.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.toast.error('Cover image must be smaller than 10 MB.');
      return;
    }
    const previous = this.coverPreview();
    if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous);
    this.coverPreview.set(URL.createObjectURL(file));
  }

  removeCover(): void {
    const previous = this.coverPreview();
    if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous);
    this.coverPreview.set(null);
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Please fix the highlighted fields.');
      return;
    }
    this.error.set(null);
    this.saving.set(true);

    const value = this.form.getRawValue();
    const input: WeddingInput = {
      ...value,
      name: value.name.trim(),
      slug: value.slug.trim(),
      coverUrl: this.coverPreview(),
    };

    const id = this.weddingId();
    const request$ = id === null ? this.weddings.create(input) : this.weddings.update(id, input);

    request$.subscribe({
      next: (w) => {
        this.toast.success(id === null ? 'Wedding created.' : 'Changes saved.');
        this.router.navigate(['/admin/weddings', w.id]);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(err instanceof Error ? err.message : 'Could not save the wedding.');
      },
    });
  }

  private setSlug(value: string): void {
    this.form.controls.slug.setValue(value);
  }

  private slugAvailableValidator(control: AbstractControl): ValidationErrors | null {
    const slug = control.get('slug')?.value as string | undefined;
    if (!slug) return null;
    return this.weddings.slugAvailable(slug, this.weddingId()) ? null : { slugTaken: true };
  }
}