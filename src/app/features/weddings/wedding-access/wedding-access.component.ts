import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import * as QRCode from 'qrcode';
import { APP_CONFIG } from '../../../core/config/app-config';
import { ToastService } from '../../../core/services/toast.service';
import { WeddingService } from '../../../core/services/wedding.service';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { QrCodeComponent } from '../../../shared/ui/qr-code/qr-code.component';

interface LinkRow {
  label: string;
  hint: string;
  url: string;
}

@Component({
  selector: 'app-wedding-access',
  imports: [DatePipe, RouterLink, IconComponent, QrCodeComponent],
  templateUrl: './wedding-access.component.html',
  styleUrl: './wedding-access.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeddingAccessComponent {
  private readonly weddings = inject(WeddingService);
  private readonly toast = inject(ToastService);

  readonly id = input.required<string>();

  readonly wedding = computed(() => this.weddings.byId(Number(this.id())));

  readonly base = computed(() => {
    const w = this.wedding();
    return w ? `${APP_CONFIG.publicBaseUrl}/w/${w.slug}` : '';
  });

  readonly links = computed<LinkRow[]>(() => [
    { label: 'Welcome page', hint: 'Where the QR code leads guests', url: this.base() },
    { label: 'Upload page', hint: 'Direct link to share photos and videos', url: `${this.base()}/upload` },
    { label: 'Gallery', hint: 'Approved photos, if gallery access allows it', url: `${this.base()}/gallery` },
  ]);

  async copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success('Link copied.');
    } catch {
      this.toast.error('Could not copy automatically. Select the link and copy it manually.');
    }
  }

  /** High-resolution PNG for printing on table cards and invitations. */
  async downloadQr(): Promise<void> {
    const w = this.wedding();
    if (!w) return;
    try {
      const url = await QRCode.toDataURL(this.base(), {
        width: 1200,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: { dark: '#2B2620', light: '#FFFFFF' },
      });
      const a = document.createElement('a');
      a.href = url;
      a.download = `${w.slug}-qr.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      this.toast.error('Could not create the QR image. Please try again.');
    }
  }

  print(): void {
    window.print();
  }
}
