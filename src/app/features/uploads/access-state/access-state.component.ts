import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccessState } from '../../../core/services/guest-access.service';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { IconName } from '../../../shared/ui/icon/icons';

interface Copy {
  icon: IconName;
  title: string;
  message: string;
}

const COPY: Partial<Record<AccessState, Copy>> = {
  NOT_FOUND: {
    icon: 'search',
    title: 'We could not find this wedding',
    message: 'The link may be incorrect, or the wedding is not open to guests yet. Please check the QR code or ask the couple for a new link.',
  },
  TOKEN_REQUIRED: {
    icon: 'lock',
    title: 'This wedding is invitation only',
    message: 'Please open the personal link you received from the couple, or scan the QR code on your invitation.',
  },
  TOKEN_INVALID: {
    icon: 'lock',
    title: 'This invitation link is not valid',
    message: 'It may have been replaced by a newer link. Ask the couple to resend your invitation.',
  },
  TOKEN_EXPIRED: {
    icon: 'clock',
    title: 'This invitation link has expired',
    message: 'For privacy, guest links stop working after a while. Ask the couple for a fresh link.',
  },
  UPLOADS_CLOSED: {
    icon: 'upload',
    title: 'Uploads are closed',
    message: 'This wedding is no longer accepting new photos and videos.',
  },
  GALLERY_PRIVATE: {
    icon: 'lock',
    title: 'The gallery is private',
    message: 'The couple has not shared the gallery with guests yet.',
  },
};

/** Friendly full-page message for every way guest access can fail. */
@Component({
  selector: 'app-access-state',
  imports: [RouterLink, IconComponent],
  templateUrl: './access-state.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessStateComponent {
  readonly state = input.required<AccessState>();
  /** Optional link back to the wedding welcome page. */
  readonly backLink = input<string[] | null>(null);
  readonly backQuery = input<Record<string, string> | null>(null);

  readonly copy = computed<Copy>(
    () =>
      COPY[this.state()] ?? {
        icon: 'alert',
        title: 'Something went wrong',
        message: 'Please try again in a moment.',
      },
  );
}
