/**
 * Central, non-secret application configuration.
 * Real secrets never live in the frontend.
 */
export const APP_CONFIG = {
  brandName: 'Saurabh Wedding Media',
  brandShort: 'SWM',

  /**
   * TRUE while the Spring Boot backend does not exist yet.
   * All data comes from MockDbService and a banner is shown in the admin UI.
   * Flip to false when the HTTP services are introduced in the backend phase.
   */
  mockApi: true,

  /** Public base URL used for building wedding/guest links and QR codes. */
  publicBaseUrl: typeof window !== 'undefined' ? window.location.origin : 'https://example.com',

  /** Upload defaults. These become server-driven settings later. */
  upload: {
    chunkSizeBytes: 5 * 1024 * 1024,
    maxPhotoBytes: 50 * 1024 * 1024,
    maxVideoBytes: 4 * 1024 * 1024 * 1024,
    photoTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
    videoTypes: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska'],
  },

  galleryPageSize: 24,
} as const;
