import { Injectable, signal } from '@angular/core';
import { APP_CONFIG } from '../config/app-config';

export interface UploadSettings {
  maxPhotoMb: number;
  maxVideoGb: number;
  allowHeic: boolean;
  allowMkv: boolean;
  chunkSizeMb: number;
}

export interface StorageAdapterInfo {
  id: string;
  label: string;
  role: string;
  status: 'ACTIVE' | 'NOT_CONFIGURED';
  detail: string;
}

/** Upload limits are configurable (the backend will validate them again server-side). */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  readonly upload = signal<UploadSettings>({
    maxPhotoMb: APP_CONFIG.upload.maxPhotoBytes / (1024 * 1024),
    maxVideoGb: APP_CONFIG.upload.maxVideoBytes / (1024 * 1024 * 1024),
    allowHeic: true,
    allowMkv: true,
    chunkSizeMb: APP_CONFIG.upload.chunkSizeBytes / (1024 * 1024),
  });

  /** Informational only: mirrors the storage abstraction planned for the backend. */
  readonly storageAdapters: StorageAdapterInfo[] = [
    {
      id: 'server1-local',
      label: 'Server 1 — local filesystem',
      role: 'Original photos, thumbnails, previews',
      status: 'ACTIVE',
      detail: 'PhotoStorageService → LocalFileStorageAdapter',
    },
    {
      id: 'server2-video',
      label: 'Server 2 — video storage',
      role: 'Original and final rendered videos',
      status: 'NOT_CONFIGURED',
      detail: 'VideoStorageService → RemoteVideoStorageAdapter (planned)',
    },
    {
      id: 'gpu-worker',
      label: 'GPU worker (RTX 5090)',
      role: 'AI analysis, editing, rendering',
      status: 'NOT_CONFIGURED',
      detail: 'GpuWorkerClient → Kafka consumer (planned)',
    },
  ];

  update(next: UploadSettings): void {
    this.upload.set(next);
  }

  allowedPhotoTypes(): string[] {
    const s = this.upload();
    return APP_CONFIG.upload.photoTypes.filter((t) => s.allowHeic || !t.includes('hei'));
  }

  allowedVideoTypes(): string[] {
    const s = this.upload();
    return APP_CONFIG.upload.videoTypes.filter((t) => s.allowMkv || !t.includes('matroska'));
  }
}
