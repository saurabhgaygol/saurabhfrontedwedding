import { Injectable, signal } from '@angular/core';
import {
  ActivityItem,
  Guest,
  MediaItem,
  ProcessingJob,
  Wedding,
  WeddingEvent,
} from '../models/models';
import { mulberry32, randomToken } from '../../shared/util/helpers';

/**
 * MOCK DATA STORE — development only.
 *
 * Holds in-memory collections so the UI can be built and reviewed before the
 * Spring Boot backend exists. Feature services read/write here today; in the
 * backend phase they will call HttpClient instead and this file is deleted.
 * Nothing here is persisted: a page reload resets everything.
 */
@Injectable({ providedIn: 'root' })
export class MockDbService {
  /** Simulates the first network load so skeleton states are visible. */
  readonly ready = signal(false);

  readonly weddings = signal<Wedding[]>(seedWeddings());
  readonly events = signal<WeddingEvent[]>(seedEvents());
  readonly guests = signal<Guest[]>(seedGuests());
  readonly media = signal<MediaItem[]>([]);
  readonly jobs = signal<ProcessingJob[]>(seedJobs());
  readonly activities = signal<ActivityItem[]>(seedActivities());

  private idCounter = 10_000;

  constructor() {
    this.media.set(seedMedia(this.guests(), this.events()));
    this.recountGuestMedia();
    setTimeout(() => this.ready.set(true), 650);
  }

  newId(): number {
    return ++this.idCounter;
  }

  pushActivity(kind: ActivityItem['kind'], message: string, weddingId: number | null): void {
    const item: ActivityItem = {
      id: this.newId(),
      kind,
      message,
      at: new Date().toISOString(),
      weddingId,
    };
    this.activities.update((list) => [item, ...list].slice(0, 40));
  }

  recountGuestMedia(): void {
    const counts = new Map<number, number>();
    for (const m of this.media()) {
      if (m.guestId && !m.deleted) counts.set(m.guestId, (counts.get(m.guestId) ?? 0) + 1);
    }
    this.guests.update((list) => list.map((g) => ({ ...g, mediaCount: counts.get(g.id) ?? 0 })));
  }
}

/* ------------------------------------------------------------------ */
/* Seed data                                                           */
/* ------------------------------------------------------------------ */

const iso = (daysFromNow: number, hour = 10): string => {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const day = (daysFromNow: number): string => iso(daysFromNow).slice(0, 10);

function seedWeddings(): Wedding[] {
  const base = {
    allowGuestUploads: true,
    allowVideoUploads: true,
    requireModeration: true,
    allowGuestDownloads: true,
    blurLevel: 'LOW',
    protectFromCleanup: false,
    coverUrl: null,
  } as const;
  return [
    {
      ...base,
      id: 1,
      slug: 'saurabh-prachi',
      name: 'Saurabh & Prachi',
      brideName: 'Prachi',
      groomName: 'Saurabh',
      date: day(-6),
      location: 'The Westin, Koregaon Park, Pune',
      description: 'A three-day celebration of family, music and the first monsoon of the year.',
      status: 'ACTIVE',
      accessMode: 'ANYONE_WITH_LINK',
      galleryVisibility: 'GUESTS_ONLY',
      coverSeed: 1,
      createdAt: iso(-60),
    },
    {
      ...base,
      id: 3,
      slug: 'rohan-ishita',
      name: 'Rohan & Ishita',
      brideName: 'Ishita',
      groomName: 'Rohan',
      date: day(-70),
      location: 'Leela Palace, Bengaluru',
      description: 'An evening reception and a sunrise ceremony.',
      status: 'COMPLETED',
      accessMode: 'ANYONE_WITH_LINK',
      galleryVisibility: 'ANYONE_WITH_LINK',
      coverSeed: 3,
      createdAt: iso(-120),
    },
  ];
}

function seedEvents(): WeddingEvent[] {
  const mk = (
    id: number,
    weddingId: number,
    name: string,
    offset: number,
    startTime: string,
    location: string,
    description: string,
    seed: number,
  ): WeddingEvent => ({
    id,
    weddingId,
    name,
    date: day(offset),
    startTime,
    location,
    description,
    uploadsEnabled: true,
    publishMode: 'AUTO',
    coverSeed: seed,
  });
  return [
    mk(1, 1, 'Haldi', -8, '10:00', 'Westin Lawn', 'Morning haldi with family.', 5),
    mk(2, 1, 'Mehendi', -8, '16:00', 'Garden Pavilion', 'Mehendi and music.', 6),
    mk(3, 1, 'Sangeet', -7, '19:30', 'Grand Ballroom', 'Performances and dinner.', 7),
    mk(4, 1, 'Wedding', -6, '11:30', 'Mandap Lawn', 'The ceremony and pheras.', 8),
    mk(5, 1, 'Reception', -6, '20:00', 'Grand Ballroom', 'Reception dinner and dance.', 9),
    mk(9, 3, 'Wedding', -70, '07:00', 'Garden Court', 'Sunrise ceremony.', 13),
    mk(10, 3, 'Reception', -70, '19:30', 'Crystal Hall', 'Evening reception.', 14),
  ];
}

const GUEST_NAMES: ReadonlyArray<readonly [string, string]> = [
  ['Aditi Deshmukh', 'Family'],
  ['Rahul Kulkarni', 'Friends'],
  ['Neha Joshi', 'Friends'],
  ['Vikram Patil', 'Family'],
  ['Sneha Rao', 'Colleagues'],
  ['Amit Sharma', 'Friends'],
  ['Pooja Iyer', 'Family'],
  ['Karan Mehta', 'Friends'],
  ['Divya Nair', 'Colleagues'],
  ['Rohit Bhosale', 'Family'],
  ['Ananya Gupta', 'Friends'],
  ['Siddharth Jain', 'Colleagues'],
  ['Meenal Pawar', 'Family'],
  ['Harshad Shinde', 'Friends'],
  ['Kavya Reddy', 'Friends'],
];

function seedGuests(): Guest[] {
  const rand = mulberry32(42);
  const out: Guest[] = [];
  let id = 1;
  for (const weddingId of [1, 3]) {
    const count = weddingId === 1 ? 15 : 6;
    for (let i = 0; i < count; i++) {
      const [name, group] = GUEST_NAMES[i % GUEST_NAMES.length];
      const first = name.split(' ')[0].toLowerCase();
      const joined = rand() > 0.25;
      out.push({
        id: id++,
        weddingId,
        name,
        email: `${first}${weddingId}${i}@example.com`,
        phone: `+91 9${Math.floor(100000000 + rand() * 899999999)}`,
        group,
        accessToken: randomToken(),
        expiresAt: weddingId === 3 ? iso(-10) : iso(45),
        status: joined ? 'JOINED' : 'INVITED',
        canUpload: true,
        canDownload: true,
        mediaCount: 0,
        lastUploadAt: null,
      });
    }
  }
  return out;
}

function seedMedia(guests: Guest[], events: WeddingEvent[]): MediaItem[] {
  const rand = mulberry32(7);
  const out: MediaItem[] = [];
  let id = 1;
  const plan: Array<[number, number]> = [
    [1, 78],
    [3, 40],
  ];
  for (const [weddingId, count] of plan) {
    const wg = guests.filter((g) => g.weddingId === weddingId && g.status === 'JOINED');
    const we = events.filter((e) => e.weddingId === weddingId);
    for (let i = 0; i < count; i++) {
      const isVideo = rand() < 0.16;
      const guest = wg[Math.floor(rand() * wg.length)];
      const event = we[Math.floor(rand() * we.length)];
      const r = rand();
      const failed = r < 0.03;
      const pending = weddingId === 1 && r > 0.82;
      const rejected = r > 0.97;
      const ts = new Date();
      ts.setHours(ts.getHours() - Math.floor(rand() * (weddingId === 3 ? 24 * 90 : 24 * 6)));
      out.push({
        id: id++,
        weddingId,
        eventId: event?.id ?? null,
        guestId: guest?.id ?? null,
        type: isVideo ? 'VIDEO' : 'PHOTO',
        fileName: isVideo
          ? `VID_${20260000 + Math.floor(rand() * 9999)}.mp4`
          : `IMG_${1000 + Math.floor(rand() * 8999)}.jpg`,
        mimeType: isVideo ? 'video/mp4' : 'image/jpeg',
        sizeBytes: isVideo
          ? Math.floor(40_000_000 + rand() * 900_000_000)
          : Math.floor(1_200_000 + rand() * 7_000_000),
        width: isVideo ? 1920 : rand() > 0.5 ? 4032 : 3024,
        height: isVideo ? 1080 : rand() > 0.5 ? 3024 : 4032,
        durationSeconds: isVideo ? Math.floor(8 + rand() * 170) : null,
        uploadStatus: failed ? 'FAILED' : 'COMPLETED',
        moderationStatus: rejected ? 'REJECTED' : pending ? 'PENDING' : 'APPROVED',
        rejectReason: rejected && id % 3 !== 0 ? 'BLUR' : null,
        originalLocation:
          !isVideo && Date.now() - ts.getTime() > 60 * 24 * 3600 * 1000 ? 'SERVER_2' : 'SERVER_1',
        seed: Math.floor(rand() * 1000),
        thumbnailUrl: null,
        createdAt: ts.toISOString(),
        deleted: false,
      });
    }
  }
  return out;
}

function seedJobs(): ProcessingJob[] {
  return [
    {
      id: 1,
      weddingId: 1,
      type: 'CINEMATIC_FILM',
      status: 'QUEUED',
      progress: 0,
      createdAt: iso(-1, 9),
      finishedAt: null,
      outputDurationSeconds: null,
      error: null,
      seed: 21,
    },
    {
      id: 2,
      weddingId: 3,
      type: 'CINEMATIC_FILM',
      status: 'COMPLETED',
      progress: 100,
      createdAt: iso(-40, 12),
      finishedAt: iso(-40, 15),
      outputDurationSeconds: 412,
      error: null,
      seed: 22,
    },
    {
      id: 3,
      weddingId: 3,
      type: 'INSTAGRAM_REEL',
      status: 'COMPLETED',
      progress: 100,
      createdAt: iso(-39, 10),
      finishedAt: iso(-39, 11),
      outputDurationSeconds: 45,
      error: null,
      seed: 23,
    },
    {
      id: 4,
      weddingId: 1,
      type: 'INSTAGRAM_REEL',
      status: 'FAILED',
      progress: 38,
      createdAt: iso(-2, 18),
      finishedAt: iso(-2, 18),
      outputDurationSeconds: null,
      error: 'Source video unreadable (sample failure).',
      seed: 24,
    },
  ];
}

function seedActivities(): ActivityItem[] {
  return [
    { id: 1, kind: 'UPLOAD', message: 'Aditi Deshmukh uploaded 12 photos to Sangeet', at: iso(0, 8), weddingId: 1 },
    { id: 2, kind: 'MODERATION', message: '9 uploads waiting for moderation', at: iso(0, 7), weddingId: 1 },
    { id: 3, kind: 'GUEST', message: 'Vikram Patil joined using the wedding QR code', at: iso(-1, 21), weddingId: 1 },
    { id: 4, kind: 'ALERT', message: '2 uploads failed checksum verification', at: iso(-1, 19), weddingId: 1 },
    { id: 6, kind: 'JOB', message: 'Film job for Rohan & Ishita completed', at: iso(-40, 15), weddingId: 3 },
  ];
}