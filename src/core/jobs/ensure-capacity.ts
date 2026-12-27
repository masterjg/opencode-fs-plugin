import { FsError } from '../support/errors/fs-error.js';
import type { JobRecord } from './job-record.js';
import type { JobRetentionPolicy } from './job-retention-policy.js';
import { NO_VALUE } from '../support/absent/no-value.js';
import type { RetainedJobCapacityPolicyDependencies } from './retained-job-capacity-policy-dependencies.js';
import type { Ro } from '../support/readonly/ro.js';

/** Evicts oldest finished jobs and schedules cleanup timers. */
export class RetainedJobCapacityPolicy implements JobRetentionPolicy {
  private readonly dependencies: Ro<RetainedJobCapacityPolicyDependencies>;

  private readonly none: undefined = NO_VALUE;

  private readonly pendingCleanups: Set<Promise<void>> = new Set<Promise<void>>();

  public constructor(dependencies: Ro<RetainedJobCapacityPolicyDependencies>) {
    this.dependencies = dependencies;
  }

  public async ensureCapacity(
    jobs: Ro<Map<string, JobRecord>>,
    retainedLimit: number,
  ): Promise<void> {
    if (jobs.size < retainedLimit) {
      return;
    }
    const victim: JobRecord | undefined = this.oldestFinishedJob(jobs);
    if (typeof victim === 'undefined') {
      throw new FsError(
        `background job retention limit reached (${String(retainedLimit)} jobs).`,
        'busy',
      );
    }
    jobs.delete(victim.id);
    this.dependencies.timer.cancel(victim.id);
    await victim.done;
    this.dependencies.timer.cancel(victim.id);
    await this.dependencies.cleaner.tolerate(
      async (): Promise<void> => await this.dependencies.store.remove(victim.statusPath),
    );
    await this.ensureCapacity(jobs, retainedLimit);
  }

  public scheduleCleanup(
    jobs: Ro<Map<string, JobRecord>>,
    job: Ro<JobRecord>,
    ttlMs: number,
  ): void {
    this.dependencies.timer.schedule(job.id, ttlMs, (): void => {
      jobs.delete(job.id);
      this.pendingCleanups.add(
        this.dependencies.cleaner.tolerate(
          async (): Promise<void> => await this.dependencies.store.remove(job.statusPath),
        ),
      );
    });
  }

  private oldestFinishedJob(jobs: Ro<Map<string, JobRecord>>): JobRecord | undefined {
    let oldest: JobRecord | undefined = this.none;
    for (const job of jobs.values()) {
      if (job.state === 'running') {
        continue;
      }
      if (typeof oldest === 'undefined' || Number(job.finishedAt) < Number(oldest.finishedAt)) {
        oldest = job;
      }
    }
    return oldest;
  }
}
