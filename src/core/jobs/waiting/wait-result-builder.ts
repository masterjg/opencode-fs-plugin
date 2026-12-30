import type { JobRecord } from '@/core/jobs/persistence/job-record.js';
import type { RecordSnapshotter as JobRecordSnapshotter } from '@/core/jobs/persistence/record-snapshotter.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Builds job wait outcomes with optional results and snapshots.
 */
export class WaitResultBuilder {
  private readonly snapshotter: JobRecordSnapshotter;

  /**
   * Creates the wait result builder instance.
   *
   * @param snapshotter The snapshotter input.
   */
  public constructor(snapshotter: JobRecordSnapshotter) {
    this.snapshotter = snapshotter;
  }

  /**
   * Builds the configured value.
   *
   * @param job The job input.
   * @param timedOut The timed out input.
   * @returns The resulting value.
   */
  public build(job: Ro<JobRecord>, timedOut: boolean): JobWait {
    return {
      ...typeof job.result === 'undefined' ? {} : { result: job.result },
      status: this.snapshotter.snapshot(job),
      timedOut,
    };
  }
}
