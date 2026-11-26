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
 * Video Studio — layout for the future GPU pipeline.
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
    { icon: 'sparkles', title: 'GPU worker', text: 'Analyses, edits, colour-grades and renders the film.' },
    { icon: 'film', title: 'Final output', text: 'Rendered file is stored on the video server.' },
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
