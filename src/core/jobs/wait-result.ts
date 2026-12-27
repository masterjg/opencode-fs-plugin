import type { JobRecord } from './job-record.js';
import type { JobWait } from './job-wait.js';
import type { Ro } from '../support/readonly/ro.js';
import type { StatusSnapshotter } from './status-snapshotter.js';
import type { WaitResultBuilder } from './wait-result-builder.js';

/** Builds job wait outcomes with optional results and snapshots. */
export class JobWaitResultBuilder implements WaitResultBuilder {
  private readonly snapshotter: Ro<StatusSnapshotter>;

  public constructor(snapshotter: Ro<StatusSnapshotter>) {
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
