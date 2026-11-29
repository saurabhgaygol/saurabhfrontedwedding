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

  /**
   * Public address of the live stream server (Server 3), without a trailing slash,
   * e.g. 'https://live.example.com/live'. Each wedding streams to <base>/<wedding slug>/guest.m3u8
   * and the guest quality limit is read from <base>/tier.json. Empty = live is not connected yet.
   */
  liveBaseUrl: '',

  /**
   * Address of the live "play another video" control (the backend calls the GPU server), e.g. '/api/live/switch'.
   * Empty = not connected: in preview mode the Live page shows sample clips, otherwise the controls stay off.
   */
  liveSwitchUrl: '',

  /**
   * When the live server (Server 3) is full, the extra guests watch one of 10 ready videos (random) so Server 3 is not loaded more.
   * The videos sit on Server 1: <overflowBaseUrl>/1.mp4 ... N.mp4  (e.g. 'https://yourdomain.com/overflow').
   * overflowCount = how many you have (e.g. 10). '' / 0 = none, guests see a "very busy" message.
   */
  overflowBaseUrl: '',
  overflowCount: 0,

  galleryPageSize: 24,
} as const;