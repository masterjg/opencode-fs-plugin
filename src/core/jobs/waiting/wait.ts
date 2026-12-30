import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';

/**
 * Result of waiting for a background job.
 */
export interface Wait {
  readonly result?: RenderedResult;
  readonly status: JobStatus;
  readonly timedOut: boolean;
}
