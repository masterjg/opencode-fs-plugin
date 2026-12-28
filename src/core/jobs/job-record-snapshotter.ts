import type { JobRecord } from './job-record.js';
import type { JobStatus } from './job-status.js';
import type { Ro } from '../support/readonly/ro.js';

/** Builds public job status snapshots while omitting internal fields. */
export class JobRecordSnapshotter {
  private readonly absentFields: Readonly<Partial<JobStatus>> = {};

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
