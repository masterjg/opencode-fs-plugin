import type { JobStatus } from './job-status.js';
import type { RenderedResult } from '../contracts/rendered-result.js';

/** Result of waiting for a background job. */
export interface JobWait {
  readonly result?: RenderedResult;
  readonly status: JobStatus;
  readonly timedOut: boolean;
}
