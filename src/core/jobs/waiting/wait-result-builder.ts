import type { JobRecord } from '../persistence/job-record.js';
import type { RecordSnapshotter as JobRecordSnapshotter } from '../persistence/record-snapshotter.js';
import type { Wait as JobWait } from './wait.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Builds job wait outcomes with optional results and snapshots. */
export class WaitResultBuilder {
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
