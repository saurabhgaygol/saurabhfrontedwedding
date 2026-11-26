import { Observable } from 'rxjs';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { APP_CONFIG } from '../../../core/config/app-config';
import { Guest, GuestInput } from '../../../core/models/models';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GuestService } from '../../../core/services/guest.service';
import { ToastService } from '../../../core/services/toast.service';
import { WeddingService } from '../../../core/services/wedding.service';
import { TimeAgoPipe } from '../../../shared/pipes/format.pipes';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { ModalComponent } from '../../../shared/ui/modal/modal.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge/status-badge.component';
import { addDaysIso, csvCell, parseCsv } from '../../../shared/util/helpers';

interface ParsedRow {
  line: number;
  data: GuestInput;
  error: string | null;
}

const MAX_CSV_BYTES = 2 * 1024 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-guest-list',
  imports: [
    ReactiveFormsModule,
    IconComponent,
    ModalComponent,
    StatusBadgeComponent,
    EmptyStateComponent,
    TimeAgoPipe,
  ],
  templateUrl: './guest-list.component.html',
  styleUrl: './guest-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuestListComponent {
  private readonly fb = inject(FormBuilder);
  private readonly guests = inject(GuestService);
  private readonly weddings = inject(WeddingService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  readonly id = input.required<string>();

  readonly ready = this.weddings.ready;
  readonly weddingId = computed(() => Number(this.id()));
  readonly wedding = computed(() => this.weddings.byId(this.weddingId()));

  readonly search = signal('');
  readonly group = signal('ALL');

  readonly all = computed(() =>
    this.guests.forWedding(this.weddingId()).filter((g) => g.status !== 'REVOKED'),
  );
  readonly groups = computed(() => ['ALL', ...new Set(this.all().map((g) => g.group).filter(Boolean))]);

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const grp = this.group();
    return this.all().filter(
      (g) =>
        (grp === 'ALL' || g.group === grp) &&
        (!q || g.name.toLowerCase().includes(q) || g.email.toLowerCase().includes(q) || g.phone.includes(q)),
    );
  });

  /* ---- add / edit dialog ---- */
  readonly dialogOpen = signal(false);
  readonly editing = signal<Guest | null>(null);
  readonly saving = signal(false);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.email]],
    phone: ['', [Validators.pattern(/^[+\d][\d\s-]{6,17}$/)]],
    group: ['Friends'],
    expiryDays: [60 as number | null],
    canUpload: [true],
    canDownload: [true],
  });

  /* ---- CSV import dialog ---- */
  readonly importOpen = signal(false);
  readonly importing = signal(false);
  readonly importFileName = signal('');
  readonly importRows = signal<ParsedRow[]>([]);
  readonly importError = signal<string | null>(null);

  readonly validImportRows = computed(() => this.importRows().filter((r) => !r.error));
  readonly invalidImportRows = computed(() => this.importRows().filter((r) => r.error));

  /* ---- link dialog ---- */
  readonly linkGuest = signal<Guest | null>(null);
  readonly linkUrl = computed(() => {
    const g = this.linkGuest();
    const w = this.wedding();
    return g && w ? this.buildLink(w.slug, g.accessToken) : '';
  });

  isExpired(g: Guest): boolean {
    return !!g.expiresAt && new Date(g.expiresAt).getTime() < Date.now();
  }

  buildLink(slug: string, token: string): string {
    return `${APP_CONFIG.publicBaseUrl}/w/${slug}/upload?t=${encodeURIComponent(token)}`;
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  /* ---------------- add / edit ---------------- */

  openCreate(): void {
    this.editing.set(null);
    this.form.reset({
      name: '',
      email: '',
      phone: '',
      group: 'Friends',
      expiryDays: 60,
      canUpload: true,
      canDownload: true,
    });
    this.dialogOpen.set(true);
  }

  openEdit(g: Guest): void {
    this.editing.set(g);
    const days = g.expiresAt
      ? Math.max(0, Math.round((new Date(g.expiresAt).getTime() - Date.now()) / 86_400_000))
      : null;
    this.form.reset({
      name: g.name,
      email: g.email,
      phone: g.phone,
      group: g.group,
      expiryDays: days,
      canUpload: g.canUpload,
      canDownload: g.canDownload,
    });
    this.dialogOpen.set(true);
  }

  closeDialog(): void {
    if (!this.saving()) this.dialogOpen.set(false);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const input: GuestInput = {
      name: v.name.trim(),
      email: v.email.trim(),
      phone: v.phone.trim(),
      group: v.group.trim(),
      canUpload: v.canUpload,
      canDownload: v.canDownload,
      expiresAt: v.expiryDays && v.expiryDays > 0 ? addDaysIso(v.expiryDays) : null,
    };
    this.saving.set(true);
    const editing = this.editing();
    const request$: Observable<unknown> = editing
      ? this.guests.update(editing.id, input)
      : this.guests.create(this.weddingId(), input);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.dialogOpen.set(false);
        this.toast.success(editing ? 'Guest updated.' : 'Guest added.');
      },
      error: () => {
        this.saving.set(false);
        this.toast.error('Could not save the guest.');
      },
    });
  }

  /* ---------------- link actions ---------------- */

  showLink(g: Guest): void {
    this.linkGuest.set(g);
  }

  async copyLink(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success('Invitation link copied.');
    } catch {
      this.toast.error('Could not copy automatically. Select the link and copy it manually.');
    }
  }

  async regenerate(g: Guest): Promise<void> {
    const ok = await this.confirm.ask({
      title: `New link for ${g.name}?`,
      message: 'The old link stops working immediately. You will need to send the new one.',
      confirmLabel: 'Generate new link',
    });
    if (!ok) return;
    this.guests.regenerateToken(g.id).subscribe(() => {
      this.toast.success('New link generated.');
      // Refresh the dialog with the new token if it is open.
      const fresh = this.guests.byId(g.id);
      if (this.linkGuest()?.id === g.id && fresh) this.linkGuest.set(fresh);
    });
  }

  async remove(g: Guest): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Remove ${g.name}?`,
      message: 'Their link stops working. Photos they already uploaded are kept.',
      confirmLabel: 'Remove guest',
      danger: true,
    });
    if (!ok) return;
    this.guests.remove(g.id).subscribe(() => this.toast.success('Guest removed.'));
  }

  /* ---------------- CSV import ---------------- */

  openImport(): void {
    this.importFileName.set('');
    this.importRows.set([]);
    this.importError.set(null);
    this.importOpen.set(true);
  }

  closeImport(): void {
    if (!this.importing()) this.importOpen.set(false);
  }

  async onCsvSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.importError.set(null);
    this.importRows.set([]);
    this.importFileName.set(file.name);

    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      this.importError.set('Please choose a .csv file.');
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      this.importError.set('This file is larger than 2 MB. Split it into smaller files.');
      return;
    }

    const text = (await file.text()).replace(/^﻿/, '');
    const table = parseCsv(text);
    if (table.length < 2) {
      this.importError.set('The file needs a header row and at least one guest.');
      return;
    }

    const header = table[0].map((h) => h.trim().toLowerCase());
    const col = (names: string[]) => header.findIndex((h) => names.includes(h));
    const nameIdx = col(['name', 'guest', 'guest name', 'full name']);
    const emailIdx = col(['email', 'e-mail', 'email address']);
    const phoneIdx = col(['phone', 'mobile', 'phone number', 'contact']);
    const groupIdx = col(['group', 'category', 'side']);

    if (nameIdx < 0) {
      this.importError.set('Could not find a "name" column in the header row.');
      return;
    }
    if (table.length - 1 > 2000) {
      this.importError.set('Import up to 2,000 guests at a time.');
      return;
    }

    const rows: ParsedRow[] = table.slice(1).map((cells, i) => {
      const get = (idx: number) => (idx >= 0 ? (cells[idx] ?? '').trim() : '');
      const data: GuestInput = {
        name: get(nameIdx),
        email: get(emailIdx),
        phone: get(phoneIdx),
        group: get(groupIdx) || 'Guests',
        expiresAt: addDaysIso(60),
        canUpload: true,
        canDownload: true,
      };
      let error: string | null = null;
      if (!data.name) error = 'Name is missing';
      else if (data.email && !EMAIL_RE.test(data.email)) error = 'Email looks invalid';
      return { line: i + 2, data, error };
    });
    this.importRows.set(rows);
  }

  confirmImport(): void {
    const rows = this.validImportRows().map((r) => r.data);
    if (!rows.length) return;
    this.importing.set(true);
    this.guests.importMany(this.weddingId(), rows).subscribe({
      next: (res) => {
        this.importing.set(false);
        this.importOpen.set(false);
        this.toast.success(
          `${res.added} guests imported${res.skipped ? `, ${res.skipped} duplicates skipped` : ''}.`,
        );
      },
      error: () => {
        this.importing.set(false);
        this.toast.error('Import failed. Nothing was added.');
      },
    });
  }

  downloadTemplate(): void {
    this.download('guest-import-template.csv', 'name,email,phone,group\nAditi Deshmukh,aditi@example.com,+91 9876543210,Family\n');
  }

  exportGuests(): void {
    const lines = ['name,email,phone,group,status,uploads'];
    for (const g of this.filtered()) {
      lines.push([g.name, g.email, g.phone, g.group, g.status, g.mediaCount].map(csvCell).join(','));
    }
    this.download(`${this.wedding()?.slug ?? 'guests'}-guests.csv`, lines.join('\n') + '\n');
  }

  private download(fileName: string, content: string): void {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
