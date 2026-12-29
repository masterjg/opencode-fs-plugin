import type { JobRecord } from '../persistence/record.js';
import type { JobRecordSnapshotter } from '../persistence/record-snapshotter.js';
import type { JobWait } from './wait.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Builds job wait outcomes with optional results and snapshots. */
export class JobWaitResultBuilder {
  private readonly snapshotter: JobRecordSnapshotter;

  public constructor(snapshotter: JobRecordSnapshotter) {
    this.snapshotter = snapshotter;
  }

  public build(job: Ro<JobRecord>, timedOut: boolean): JobWait {
    return {
      ...typeof job.result === 'undefined' ? {} : { result: job.result },
      status: this.snapshotter.snapshot(job),
      timedOut,
    };
  }
}
