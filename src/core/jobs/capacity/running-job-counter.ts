import { Digits } from '@/core/support/numbers/digits.js';
import type { Registry as JobRegistry } from '../persistence/registry.js';

/** Counts running jobs in a job record map. */
export class RunningJobCounter {
  private readonly one: number = Digits.one;

  private readonly zero: number = Digits.zero;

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
