import type { JobRecord } from './job-record.js';
import type { Ro } from '../support/readonly/ro.js';

/** Evicts completed jobs and schedules cleanup when retention capacity is reached. */
export interface JobRetentionPolicy {
  readonly ensureCapacity: (
    jobs: Ro<Map<string, JobRecord>>,
    retainedLimit: number,
  ) => Promise<void>;
  readonly scheduleCleanup: (
    jobs: Ro<Map<string, JobRecord>>,
    job: Ro<JobRecord>,
    ttlMs: number,
  ) => void;
}
