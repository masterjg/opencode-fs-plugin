import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Registry as JobRegistry } from '@/core/jobs/persistence/registry.js';

/** Counts running jobs in a job record map. */
export class RunningJobCounter {
  private readonly runningIncrement: number = CollectionSizes.single;

  public count(jobs: JobRegistry): number {
    let count: number = CollectionSizes.empty;
    for (const job of jobs.list()) {
      if (job.state === 'running') {
        count += this.runningIncrement;
      }
    }
    return count;
  }
}
