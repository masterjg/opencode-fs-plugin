import type { JobRecord } from './job-record.js';
import type { JobStatus } from './job-status.js';
import type { Ro } from '../support/readonly/ro.js';

/** Builds public status snapshots from internal job records. */
export interface StatusSnapshotter {
  readonly snapshot: (job: Ro<JobRecord>) => JobStatus;
}
