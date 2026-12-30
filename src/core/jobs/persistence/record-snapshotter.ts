import type { JobRecord } from '@/core/jobs/persistence/job-record.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Builds public job status snapshots while omitting internal fields.
 */
export class RecordSnapshotter {
  private readonly absentFields: Readonly<Partial<JobStatus>> = {};

  /**
   * Handles the snapshot operation.
   *
   * @param job The job input.
   * @returns The resulting value.
   */
  public snapshot(job: Ro<JobRecord>): JobStatus {
    return {
      ...typeof job.error === 'undefined' ? this.absentFields : { error: job.error },
      ...typeof job.finishedAt === 'undefined' ? this.absentFields : { finishedAt: job.finishedAt },
      id: job.id,
      startedAt: job.startedAt,
      state: job.state,
      statusPath: job.statusPath,
      tool: job.tool,
    };
  }
}
