import type { JobRecord } from './job-record.js';
import type { JobWait } from './job-wait.js';
import type { Ro } from '../support/readonly/ro.js';

/** Builds waiting responses from internal job records. */
export interface WaitResultBuilder {
  readonly build: (job: Ro<JobRecord>, timedOut: boolean) => JobWait;
}
