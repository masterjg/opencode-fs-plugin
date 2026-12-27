import type { JobRecord } from './job-record.js';
import type { Ro } from '../support/readonly/ro.js';

/** Waits for a job completion promise with a timeout. */
export interface JobCompletionWaiter {
  readonly wait: (job: Ro<JobRecord>, timeoutMs: number) => Promise<void>;
}
