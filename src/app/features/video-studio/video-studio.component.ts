import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { JobType } from '../../core/models/models';
import { ProcessingService } from '../../core/services/processing.service';
import { WeddingService } from '../../core/services/wedding.service';
import { DurationPipe, TimeAgoPipe } from '../../shared/pipes/format.pipes';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header/page-header.component';
import { ProgressBarComponent } from '../../shared/ui/progress-bar/progress-bar.component';
import { StatusBadgeComponent } from '../../shared/ui/status-badge/status-badge.component';
import { tileBackground } from '../../shared/util/visuals';

const JOB_LABEL: Record<JobType, string> = {
  CINEMATIC_FILM: 'Cinematic film',
  INSTAGRAM_REEL: 'Instagram reel',
};

/**
 * Video Studio — layout for the future GPU pipeline, with what each server does.
 * Nothing here is functional yet: there is no worker, so creating or retrying
 * jobs is intentionally disabled and the sample rows are labelled as samples.
 */
@Component({
  selector: 'app-video-studio',
  imports: [
    PageHeaderComponent,
    IconComponent,
    StatusBadgeComponent,
    ProgressBarComponent,
    EmptyStateComponent,
    DurationPipe,
    TimeAgoPipe,
  ],
  templateUrl: './video-studio.component.html',
  styleUrl: './video-studio.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VideoStudioComponent {
  private readonly processing = inject(ProcessingService);
  private readonly weddings = inject(WeddingService);

  readonly ready = this.processing.ready;
  readonly gpuConnected = this.processing.gpuWorkerConnected;
  readonly queue = this.processing.queue;
  readonly history = this.processing.history;

  readonly pipeline = [
    { icon: 'upload', title: 'Create job', text: 'Job is stored in MySQL with the chosen photos and videos.' },
    { icon: 'server', title: 'Queue', text: 'A Kafka event carries only IDs and storage references.' },
    { icon: 'sparkles', title: 'GPU worker', text: 'Takes the source videos from Server 3, then edits, colour-grades and renders the film.' },
    { icon: 'film', title: 'Final output', text: 'The finished film is saved on Server 3 (the video server).' },
    { icon: 'shield', title: 'Backup copy', text: 'One backup copy of every final video is kept on Server 2.' },
  ] as const;

  /** What each server does. Plan only: no server is connected while the backend is not built. */
  readonly servers = [
    {
      name: 'Server 1',
      role: 'App and photos',
      specs: '10 GB RAM · 2 CPU · 150 GB · 2 Gbps',
      points: [
        'Runs the Angular app, Spring Boot API, MySQL, Redis, Kafka and Nginx.',
        'Stores every original photo; guests download their photos from here.',
        'When the disk reaches 96%, the oldest photo that already has a verified backup is removed first.',
        'Holds the 10 ready videos shown to extra guests when live is full.',
      ],
    },
    {
      name: 'Server 2',
      role: 'Backup and thumbnails',
      specs: '2 Gbps port',
      points: [
        'Makes thumbnails and previews.',
        'Keeps a backup copy of every original photo, checked with a checksum.',
        'Keeps one backup copy of every final video made by the GPU.',
        'If Server 1 goes down, serves the photos until Server 1 is restored.',
      ],
    },
    {
      name: 'Server 3',
      role: 'Videos and live',
      specs: '12 GB RAM · 2 CPU · 200 GB',
      points: [
        'Stores all videos, including the final films from the GPU. Admin uploaded videos come here.',
        'The GPU takes its source videos from here and saves the finished film back here.',
        'Live: pulls the chunks from the GPU, caches them in RAM and sends them to guests. Guest quality follows the load (1080p down to 360p).',
        'Saves every finished live as a recording; guests see a random one while no live is running.',
      ],
    },
    {
      name: 'GPU server',
      role: 'Live encoding and AI films',
      specs: 'RTX 5090',
      points: [
        'Takes the live feed from OBS and makes all the qualities. Guests never connect to it.',
        'Edits, colour-grades and renders the cinematic films and Instagram reels.',
        'Result of every job goes to Server 3.',
      ],
    },
  ] as const;

  typeLabel(type: JobType): string {
    return JOB_LABEL[type];
  }

  weddingName(id: number): string {
    return this.weddings.byId(id)?.name ?? 'Unknown wedding';
  }

  cover(seed: number): string {
    return tileBackground(seed);
  }
}