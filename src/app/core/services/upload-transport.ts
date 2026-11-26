import { InjectionToken } from '@angular/core';
import { Observable, throwError, timer } from 'rxjs';
import { map } from 'rxjs/operators';

/**
 * How one chunk of a file reaches storage.
 *
 * Backend phase: an HttpUploadTransport will
 *   1. POST /api/uploads            -> authorized upload session (short-lived)
 *   2. PUT  <session>/chunks/{n}    -> each chunk (photos -> Server 1, videos -> Server 2 directly)
 *   3. POST /api/uploads/{id}/complete (checksum verification)
 * Big video bytes then never pass through Spring Boot memory.
 */
export interface UploadTransport {
  uploadChunk(request: ChunkRequest): Observable<void>;
}

export interface ChunkRequest {
  uploadKey: string;
  chunkIndex: number;
  totalChunks: number;
  file: File;
  /** Estimated UI time budget for this chunk (simulation only). */
  paceMs: number;
}

export const UPLOAD_TRANSPORT = new InjectionToken<UploadTransport>('UPLOAD_TRANSPORT');

/**
 * DEVELOPMENT ONLY — sends nothing anywhere.
 * Simulates latency and one random network interruption per file, so retry and
 * resume behaviour can be reviewed in the UI.
 */
export class SimulatedUploadTransport implements UploadTransport {
  private readonly alreadyFailed = new Set<string>();

  uploadChunk(req: ChunkRequest): Observable<void> {
    const midpoint = Math.floor(req.totalChunks / 2);
    const shouldFail =
      req.totalChunks > 1 &&
      req.chunkIndex === midpoint &&
      !this.alreadyFailed.has(req.uploadKey) &&
      this.hashToUnit(req.uploadKey) < 0.35;

    if (shouldFail) {
      this.alreadyFailed.add(req.uploadKey);
      return timer(req.paceMs).pipe(
        map(() => {
          throw new Error('Network interrupted (simulated). Retry resumes from the last chunk.');
        }),
      );
    }
    if (req.chunkIndex < 0) {
      return throwError(() => new Error('Invalid chunk'));
    }
    return timer(req.paceMs).pipe(map(() => void 0));
  }

  private hashToUnit(s: string): number {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return (h % 1000) / 1000;
  }
}
