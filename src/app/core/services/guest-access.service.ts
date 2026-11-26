import { Injectable, inject } from '@angular/core';
import { Guest, WeddingSummary } from '../models/models';
import { GuestService } from './guest.service';
import { WeddingService } from './wedding.service';

export type AccessState =
  | 'LOADING'
  | 'OK'
  | 'NOT_FOUND'
  | 'TOKEN_REQUIRED'
  | 'TOKEN_INVALID'
  | 'TOKEN_EXPIRED'
  | 'UPLOADS_CLOSED'
  | 'GALLERY_PRIVATE';

export interface AccessResult {
  state: AccessState;
  wedding: WeddingSummary | null;
  guest: Guest | null;
}

/**
 * Guest-side access decisions. This mirrors the rules the backend will enforce
 * (the real check ALWAYS happens server-side; the UI only reflects it).
 * Wedding existence is not revealed for private/draft weddings: they look "not found".
 */
@Injectable({ providedIn: 'root' })
export class GuestAccessService {
  private readonly weddings = inject(WeddingService);
  private readonly guests = inject(GuestService);

  resolve(slug: string, token: string | undefined, purpose: 'VIEW' | 'UPLOAD' | 'GALLERY'): AccessResult {
    if (!this.weddings.ready()) return { state: 'LOADING', wedding: null, guest: null };

    const wedding = this.weddings.bySlug(slug) ?? null;
    if (!wedding || wedding.accessMode === 'ADMIN_ONLY' || wedding.status === 'DRAFT' || wedding.status === 'ARCHIVED') {
      return { state: 'NOT_FOUND', wedding: null, guest: null };
    }

    // ---- identify the guest from the token, if one was supplied ----
    let guest: Guest | null = null;
    if (token) {
      const check = this.guests.validateToken(wedding.id, token);
      if (check === 'INVALID') return { state: 'TOKEN_INVALID', wedding, guest: null };
      if (check === 'EXPIRED') return { state: 'TOKEN_EXPIRED', wedding, guest: null };
      guest = this.guests.all().find((g) => g.weddingId === wedding.id && g.accessToken === token) ?? null;
    } else if (wedding.accessMode === 'PRIVATE_INVITE') {
      return { state: 'TOKEN_REQUIRED', wedding, guest: null };
    }

    if (purpose === 'GALLERY') {
      if (wedding.galleryVisibility === 'ADMIN_ONLY') return { state: 'GALLERY_PRIVATE', wedding, guest };
      return { state: 'OK', wedding, guest };
    }

    if (purpose === 'UPLOAD') {
      const canUpload =
        wedding.status === 'ACTIVE' && wedding.allowGuestUploads && (guest ? guest.canUpload : true);
      if (!canUpload) return { state: 'UPLOADS_CLOSED', wedding, guest };
    }

    return { state: 'OK', wedding, guest };
  }
}
