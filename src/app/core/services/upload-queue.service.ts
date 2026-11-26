import { Injectable, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { MediaType, UploadItem } from '../models/models';
import { MediaService } from './media.service';
import { SettingsService } from './settings.service';
import { UPLOAD_TRANSPORT } from './upload-transport';

export interface UploadContext {
  weddingId: number;
  guestId: number | null;
  requireModeration: boolean;
  allowVideo: boolean;
}

export interface AddResult {
  accepted: number;
  rejected: Array<{ name: string; reason: string }>;
}

const MAX_PARALLEL = 2;

/**
 * Client-side upload queue: validation, duplicate detection, chunking,
 * pause/resume, cancel and retry. Chunks go through UPLOAD_TRANSPORT, which is
 * a simulation until the backend exists. Files are never read into memory as a
 * whole — only File metadata and (for photos) a preview URL are used.
 */
@Injectable({ providedIn: 'root' })
export class UploadQueueService {
  private readonly transport = inject(UPLOAD_TRANSPORT);
  private readonly media = inject(MediaService);
  private readonly settings = inject(SettingsService);

  readonly items = signal<UploadItem[]>([]);
  private context: UploadContext | null = null;
  private readonly subs = new Map<string, Subscription>();
  private readonly finishedKeys = new Set<string>();

  readonly activeCount = computed(
    () => this.items().filter((i) => i.status === 'UPLOADING' || i.status === 'QUEUED').length,
  );
  readonly completedCount = computed(() => this.items().filter((i) => i.status === 'COMPLETED').length);
  readonly failedCount = computed(() => this.items().filter((i) => i.status === 'FAILED').length);
  readonly overallProgress = computed(() => {
    const list = this.items().filter((i) => i.status !== 'REJECTED' && i.status !== 'CANCELLED');
    if (!list.length) return 0;
    return Math.round(list.reduce((s, i) => s + i.progress, 0) / list.length);
  });

  configure(context: UploadContext): void {
    this.context = context;
  }

  /** Reset when the guest leaves the page / switches wedding. */
  reset(): void {
    this.subs.forEach((s) => s.unsubscribe());
    this.subs.clear();
    this.items().forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl));
    this.items.set([]);
    this.finishedKeys.clear();
  }

  add(files: File[], eventId: number | null): AddResult {
    const result: AddResult = { accepted: 0, rejected: [] };
    const cfg = this.settings.upload();
    const newItems: UploadItem[] = [];

    for (const file of files) {
      const type = this.detectType(file);
      const key = `${file.name}|${file.size}|${file.lastModified}`;

      if (!type) {
        result.rejected.push({ name: file.name, reason: 'Unsupported file type' });
        continue;
      }
      if (type === 'VIDEO' && this.context && !this.context.allowVideo) {
        result.rejected.push({ name: file.name, reason: 'Video uploads are turned off for this wedding' });
        continue;
      }
      const maxBytes = type === 'PHOTO' ? cfg.maxPhotoMb * 1024 * 1024 : cfg.maxVideoGb * 1024 * 1024 * 1024;
      if (file.size === 0) {
        result.rejected.push({ name: file.name, reason: 'File is empty' });
        continue;
      }
      if (file.size > maxBytes) {
        result.rejected.push({
          name: file.name,
          reason: `Larger than the ${type === 'PHOTO' ? cfg.maxPhotoMb + ' MB' : cfg.maxVideoGb + ' GB'} limit`,
        });
        continue;
      }
      const duplicate =
        this.finishedKeys.has(key) || this.items().some((i) => i.key === key && i.status !== 'CANCELLED') ||
        newItems.some((i) => i.key === key);
      if (duplicate) {
        result.rejected.push({ name: file.name, reason: 'Already uploaded or in the queue' });
        continue;
      }

      const chunk = cfg.chunkSizeMb * 1024 * 1024;
      newItems.push({
        key,
        file,
        type,
        eventId,
        status: 'QUEUED',
        progress: 0,
        totalChunks: Math.max(1, Math.ceil(file.size / chunk)),
        uploadedChunks: 0,
        message: null,
        previewUrl: type === 'PHOTO' && file.type !== 'image/heic' && file.type !== 'image/heif'
          ? URL.createObjectURL(file)
          : null,
      });
      result.accepted++;
    }

    if (newItems.length) {
      this.items.update((list) => [...list, ...newItems]);
      this.pump();
    }
    return result;
  }

  pause(key: string): void {
    this.subs.get(key)?.unsubscribe();
    this.subs.delete(key);
    this.patch(key, { status: 'PAUSED', message: 'Paused' });
    this.pump();
  }

  resume(key: string): void {
    this.patch(key, { status: 'QUEUED', message: null });
    this.pump();
  }

  retry(key: string): void {
    // Resumes from the last uploaded chunk instead of starting over.
    this.patch(key, { status: 'QUEUED', message: null });
    this.pump();
  }

  cancel(key: string): void {
    this.subs.get(key)?.unsubscribe();
    this.subs.delete(key);
    const item = this.items().find((i) => i.key === key);
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    this.patch(key, { status: 'CANCELLED', message: 'Cancelled', previewUrl: null });
    this.pump();
  }

  clearFinished(): void {
    this.items.update((list) =>
      list.filter((i) => i.status !== 'COMPLETED' && i.status !== 'CANCELLED' && i.status !== 'REJECTED'),
    );
  }

  /* ---------------- internals ---------------- */

  private pump(): void {
    const running = this.items().filter((i) => i.status === 'UPLOADING').length;
    const slots = MAX_PARALLEL - running;
    if (slots <= 0) return;
    this.items()
      .filter((i) => i.status === 'QUEUED')
      .slice(0, slots)
      .forEach((i) => this.start(i.key));
  }

  private start(key: string): void {
    this.patch(key, { status: 'UPLOADING', message: null });
    this.sendNextChunk(key);
  }

  private sendNextChunk(key: string): void {
    const item = this.items().find((i) => i.key === key);
    if (!item || item.status !== 'UPLOADING') return;

    if (item.uploadedChunks >= item.totalChunks) {
      this.complete(item);
      return;
    }

    const paceMs = Math.max(40, Math.min(320, Math.floor(7000 / item.totalChunks)));
    const sub = this.transport
      .uploadChunk({
        uploadKey: item.key,
        chunkIndex: item.uploadedChunks,
        totalChunks: item.totalChunks,
        file: item.file,
        paceMs,
      })
      .subscribe({
        next: () => {
          const uploaded = item.uploadedChunks + 1;
          this.patch(key, {
            uploadedChunks: uploaded,
            progress: Math.round((uploaded / item.totalChunks) * 100),
          });
          this.subs.delete(key);
          this.sendNextChunk(key);
        },
        error: (err: unknown) => {
          this.subs.delete(key);
          this.patch(key, {
            status: 'FAILED',
            message: err instanceof Error ? err.message : 'Upload failed',
          });
          this.pump();
        },
      });
    this.subs.set(key, sub);
  }

  private complete(item: UploadItem): void {
    const ctx = this.context;
    this.finishedKeys.add(item.key);
    this.patch(item.key, { status: 'COMPLETED', progress: 100, message: null });

    if (ctx) {
      this.media.addUploaded({
        weddingId: ctx.weddingId,
        eventId: item.eventId,
        guestId: ctx.guestId,
        type: item.type,
        fileName: item.file.name,
        mimeType: item.file.type || (item.type === 'PHOTO' ? 'image/jpeg' : 'video/mp4'),
        sizeBytes: item.file.size,
        width: 0,
        height: 0,
        durationSeconds: null,
        uploadStatus: 'COMPLETED',
        moderationStatus: ctx.requireModeration ? 'PENDING' : 'APPROVED',
        seed: Math.floor(Math.random() * 1000),
        thumbnailUrl: item.previewUrl,
      });
    }
    this.pump();
  }

  private detectType(file: File): MediaType | null {
    const mime = file.type.toLowerCase();
    if (this.settings.allowedPhotoTypes().includes(mime)) return 'PHOTO';
    if (this.settings.allowedVideoTypes().includes(mime)) return 'VIDEO';
    // Some phones report an empty MIME type; fall back to the extension.
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!mime) {
      if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return 'PHOTO';
      if (this.settings.upload().allowHeic && ['heic', 'heif'].includes(ext)) return 'PHOTO';
      if (['mp4', 'mov', 'webm'].includes(ext)) return 'VIDEO';
    }
    return null;
  }

  private patch(key: string, changes: Partial<UploadItem>): void {
    this.items.update((list) => list.map((i) => (i.key === key ? { ...i, ...changes } : i)));
  }
}

export const UPLOAD_ACCEPT = [...APP_CONFIG.upload.photoTypes, ...APP_CONFIG.upload.videoTypes].join(',');
