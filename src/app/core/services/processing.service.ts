import { Injectable, computed, inject } from '@angular/core';
import { MockDbService } from '../mock/mock-db.service';
import { ProcessingJob } from '../models/models';

/**
 * Read-only view of processing jobs.
 *
 * IMPORTANT: no GPU worker exists yet, so this service deliberately offers no
 * way to create, run or retry jobs. The sample rows only demonstrate the
 * Video Studio layout. Creating real jobs arrives with the GPU phase
 * (Kafka `video.processing.requested` -> GPU worker).
 */
@Injectable({ providedIn: 'root' })
export class ProcessingService {
  private readonly db = inject(MockDbService);

  readonly ready = this.db.ready;
  readonly gpuWorkerConnected = false;

  readonly queue = computed<ProcessingJob[]>(() =>
    this.db
      .jobs()
      .filter((j) => j.status === 'QUEUED' || j.status === 'RUNNING' || j.status === 'FAILED')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );

  readonly history = computed<ProcessingJob[]>(() =>
    this.db
      .jobs()
      .filter((j) => j.status === 'COMPLETED')
      .sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '')),
  );
}
