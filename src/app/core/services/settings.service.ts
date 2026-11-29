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

export interface DiskInfo {
  id: string;
  label: string;
  note: string;
  usedGb: number;
  totalGb: number;
}

export interface BackupInfo {
  /** Share of Server 1 originals with a verified copy on Server 2. */
  verifiedPercent: number;
  waitingFiles: number;
  lastCheckedAt: string;
}

export interface CleanupSettings {
  /** Originals stay on Server 1 at least this many days before they can be moved. */
  keepDays: number;
  warnPercent: number;
  urgentPercent: number;
  /** At this disk level the oldest originals move to Server 2 as new photos arrive. */
  cleanupPercent: number;
}

export interface AlertSettings {
  whatsapp: string;
  telegram: string;
  email: string;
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
      id: 'server3-video',
      label: 'Server 3 — video storage',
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

  /** Mock numbers. The backend will report the real disk, backup and cleanup state. */
  readonly disks = signal<DiskInfo[]>([
    { id: 'server1', label: 'Server 1 — photos', note: 'Originals, thumbnails, previews', usedGb: 71, totalGb: 100 },
    { id: 'server2', label: 'Server 2 — backup', note: 'Copy of every original', usedGb: 190, totalGb: 1000 },
  ]);

  readonly backup = signal<BackupInfo>({
    verifiedPercent: 98.7,
    waitingFiles: 14,
    lastCheckedAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  });

  readonly cleanup = signal<CleanupSettings>({
    keepDays: 60,
    warnPercent: 80,
    urgentPercent: 90,
    cleanupPercent: 96,
  });

  readonly alerts = signal<AlertSettings>({ whatsapp: '', telegram: '', email: '' });

  updateCleanup(next: CleanupSettings): void {
    this.cleanup.set(next);
  }

  updateAlerts(next: AlertSettings): void {
    this.alerts.set(next);
  }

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