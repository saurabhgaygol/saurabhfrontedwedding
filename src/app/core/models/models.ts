/**
 * Domain models. These mirror the backend DTOs that will be built in the
 * Spring Boot phase, so the API swap should not change component code.
 */

export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'WEDDING_MANAGER' | 'MODERATOR' | 'GUEST';

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

/* ---------------- Weddings ---------------- */

export type WeddingStatus = 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
export type AccessMode = 'PRIVATE_INVITE' | 'ANYONE_WITH_LINK' | 'ADMIN_ONLY';
export type GalleryVisibility = 'GUESTS_ONLY' | 'ANYONE_WITH_LINK' | 'ADMIN_ONLY';

/** How strictly blurry photos are rejected. LOW rejects only very blurry photos. */
export type BlurLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Wedding {
  id: number;
  slug: string;
  name: string;
  brideName: string;
  groomName: string;
  /** ISO date (yyyy-MM-dd) */
  date: string;
  location: string;
  description: string;
  status: WeddingStatus;
  accessMode: AccessMode;
  galleryVisibility: GalleryVisibility;
  allowGuestUploads: boolean;
  allowVideoUploads: boolean;
  requireModeration: boolean;
  allowGuestDownloads: boolean;
  /** Photos blurrier than this level are rejected automatically. */
  blurLevel: BlurLevel;
  /** When on, this wedding's originals are never moved off Server 1 by the disk cleanup. */
  protectFromCleanup: boolean;
  /** Visual seed used for placeholder cover art until real covers exist. */
  coverSeed: number;
  coverUrl?: string | null;
  createdAt: string;
}

export interface WeddingStats {
  guestCount: number;
  photoCount: number;
  videoCount: number;
  storageBytes: number;
  pendingCount: number;
}

export type WeddingSummary = Wedding & WeddingStats;

export type WeddingInput = Omit<Wedding, 'id' | 'createdAt' | 'coverSeed'>;

/* ---------------- Events ---------------- */

/** AUTO: photos go live as soon as they are processed. REVIEW: they wait for approval first. */
export type PublishMode = 'AUTO' | 'REVIEW';

export interface WeddingEvent {
  id: number;
  weddingId: number;
  name: string;
  /** ISO date */
  date: string;
  /** HH:mm */
  startTime: string;
  location: string;
  description: string;
  uploadsEnabled: boolean;
  publishMode: PublishMode;
  coverSeed: number;
}

export type EventInput = Omit<WeddingEvent, 'id' | 'coverSeed'>;

/* ---------------- Guests ---------------- */

export type GuestStatus = 'INVITED' | 'JOINED' | 'REVOKED';

export interface Guest {
  id: number;
  weddingId: number;
  name: string;
  email: string;
  phone: string;
  group: string;
  /** Opaque random token. Never a sequential id. */
  accessToken: string;
  /** ISO date-time; null means never expires */
  expiresAt: string | null;
  status: GuestStatus;
  canUpload: boolean;
  canDownload: boolean;
  mediaCount: number;
  lastUploadAt: string | null;
}

export type GuestInput = Pick<
  Guest,
  'name' | 'email' | 'phone' | 'group' | 'expiresAt' | 'canUpload' | 'canDownload'
>;

/* ---------------- Media ---------------- */

export type MediaType = 'PHOTO' | 'VIDEO';
export type ModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type UploadStatus = 'COMPLETED' | 'PROCESSING' | 'FAILED';
/** Why a photo was auto-rejected (set by the server). */
export type RejectReason = 'BLUR';
/** Where the original file lives now. Older originals move to Server 2 when Server 1 disk is nearly full. */
export type OriginalLocation = 'SERVER_1' | 'SERVER_2';

export interface MediaItem {
  id: number;
  weddingId: number;
  eventId: number | null;
  guestId: number | null;
  type: MediaType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  durationSeconds: number | null;
  uploadStatus: UploadStatus;
  moderationStatus: ModerationStatus;
  /** Set when the server rejected the photo automatically (e.g. too blurry). */
  rejectReason?: RejectReason | null;
  /** Defaults to SERVER_1 when missing. */
  originalLocation?: OriginalLocation;
  /** Visual seed for placeholder thumbnails. */
  seed: number;
  /** Set once real thumbnails exist. */
  thumbnailUrl?: string | null;
  createdAt: string;
  deleted: boolean;
}

export type MediaSort = 'NEWEST' | 'OLDEST' | 'LARGEST' | 'NAME';

export interface MediaFilter {
  weddingId?: number | null;
  eventId?: number | null;
  guestId?: number | null;
  type?: MediaType | null;
  moderation?: ModerationStatus | null;
  rejectReason?: RejectReason | null;
  search?: string;
  sort?: MediaSort;
  showDeleted?: boolean;
}

/* ---------------- Devices (photographer phones and laptops) ---------------- */

export type DeviceType = 'MOBILE' | 'LAPTOP';

export interface Device {
  id: number;
  name: string;
  type: DeviceType;
  /** Photographer or staff member who signed in on this device. */
  owner: string;
  lastSeenAt: string;
  /** Photos waiting on the device to be uploaded. */
  queueCount: number;
  uploadedToday: number;
  /** Event the device is currently sending photos to. */
  eventName: string | null;
  disabled: boolean;
}

/* ---------------- Processing / AI studio ---------------- */

export type JobType = 'CINEMATIC_FILM' | 'INSTAGRAM_REEL';
export type JobStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export interface ProcessingJob {
  id: number;
  weddingId: number;
  type: JobType;
  status: JobStatus;
  progress: number;
  createdAt: string;
  finishedAt: string | null;
  outputDurationSeconds: number | null;
  error: string | null;
  seed: number;
}

/* ---------------- Dashboard ---------------- */

export interface ActivityItem {
  id: number;
  kind: 'UPLOAD' | 'GUEST' | 'WEDDING' | 'MODERATION' | 'JOB' | 'ALERT';
  message: string;
  at: string;
  weddingId: number | null;
}

export interface DashboardStats {
  totalWeddings: number;
  activeWeddings: number;
  totalGuests: number;
  totalPhotos: number;
  totalVideos: number;
  storageBytes: number;
  pendingModeration: number;
  failedUploads: number;
  processingJobs: number;
}

export interface UploadDayPoint {
  label: string;
  photos: number;
  videos: number;
}

/* ---------------- Upload queue (guest side) ---------------- */

export type UploadItemStatus =
  | 'QUEUED'
  | 'UPLOADING'
  | 'PAUSED'
  | 'FAILED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED';

export interface UploadItem {
  key: string;
  file: File;
  type: MediaType;
  eventId: number | null;
  status: UploadItemStatus;
  progress: number;
  totalChunks: number;
  uploadedChunks: number;
  message: string | null;
  previewUrl: string | null;
}