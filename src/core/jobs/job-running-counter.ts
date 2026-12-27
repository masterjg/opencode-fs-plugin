import type { JobRecord } from './job-record.js';
import type { Ro } from '../support/readonly/ro.js';

/** Counts jobs currently in the running state. */
export interface JobRunningCounter {
  readonly count: (jobs: Ro<Map<string, JobRecord>>) => number;
}
