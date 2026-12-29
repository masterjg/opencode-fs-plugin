import type { Registry as JobRegistry } from '../persistence/registry.js';

import { ONE } from '../../support/numbers/digits/one.js';
import { ZERO } from '../../support/numbers/digits/zero.js';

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
