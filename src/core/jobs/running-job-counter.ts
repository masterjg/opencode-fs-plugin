import type { JobRecord } from './job-record.js';
import type { JobRunningCounter } from './job-running-counter.js';
import { ONE } from '../support/numbers/one.js';
import type { Ro } from '../support/readonly/ro.js';
import { ZERO } from '../support/numbers/zero.js';

/** Counts running jobs in a job record map. */
export class RunningJobCounter implements JobRunningCounter {
  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  public count(jobs: Ro<Map<string, JobRecord>>): number {
    let count: number = this.zero;
    for (const job of jobs.values()) {
      if (job.state === 'running') {
        count += this.one;
      }
    }
    return count;
  }
}
