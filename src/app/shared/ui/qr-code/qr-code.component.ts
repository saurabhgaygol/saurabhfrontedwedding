import { ChangeDetectionStrategy, Component, effect, input, signal } from '@angular/core';
import * as QRCode from 'qrcode';

/**
 * Renders a real, scannable QR code for any URL (generated in the browser).
 * The backend will later also generate/store the QR image for printing.
 */
@Component({
  selector: 'app-qr-code',
  templateUrl: './qr-code.component.html',
  styleUrl: './qr-code.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QrCodeComponent {
  readonly value = input.required<string>();
  readonly size = input(220);
  readonly label = input('QR code');

  readonly dataUrl = signal<string | null>(null);
  readonly failed = signal(false);

  constructor() {
    effect((onCleanup) => {
      const value = this.value();
      const size = this.size();
      let cancelled = false;
      onCleanup(() => (cancelled = true));

      QRCode.toDataURL(value, {
        width: size * 2, // crisp on high-DPI screens
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#2B2620', light: '#FFFFFF' },
      })
        .then((url: string) => {
          if (cancelled) return;
          this.dataUrl.set(url);
          this.failed.set(false);
        })
        .catch(() => {
          if (!cancelled) this.failed.set(true);
        });
    });
  }
}
