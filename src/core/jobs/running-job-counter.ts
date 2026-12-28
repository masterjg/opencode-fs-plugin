import type { JobRegistry } from './job-registry.js';

import { ONE } from '../support/numbers/one.js';
import { ZERO } from '../support/numbers/zero.js';

/** Counts running jobs in a job record map. */
export class RunningJobCounter {
  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  public count(jobs: JobRegistry): number {
    let count: number = this.zero;
    for (const job of jobs.list()) {
      if (job.state === 'running') {
        count += this.one;
      }
    }
    return count;
  }
}
