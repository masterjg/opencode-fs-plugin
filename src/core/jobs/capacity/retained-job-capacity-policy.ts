import type { AtomicJobStore } from '@/core/jobs/persistence/atomic-job-store.js';
import type { CleanupErrorTolerator } from '@/core/jobs/waiting/cleanup-error-tolerator.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { JobRecord } from '@/core/jobs/persistence/job-record.js';
import type { Registry as JobRegistry } from '@/core/jobs/persistence/registry.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { JobTimer as RuntimeJobTimer } from '@/core/jobs/runtime/job-timer.js';

/**
 * Evicts oldest finished jobs and schedules cleanup timers.
 */
export class RetainedJobCapacityPolicy {
  private readonly dependencies: Ro<RetainedJobCapacityPolicyDependencies>;

  private readonly none: undefined = NO_VALUE;

  private readonly pendingCleanups: Set<Promise<void>> = new Set<Promise<void>>();

  /**
   * Creates the retained job capacity policy instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<RetainedJobCapacityPolicyDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Ensures the capacity.
   *
   * @param jobs The jobs input.
   * @param retainedLimit The retained limit input.
   */
  public async ensureCapacity(
    jobs: JobRegistry,
    retainedLimit: number,
  ): Promise<void> {
    if (jobs.size() < retainedLimit) {
      return;
    }
    const victim: Ro<JobRecord> | undefined = this.oldestFinishedJob(jobs);
    if (typeof victim === 'undefined') {
      throw new FsError(
        `background job retention limit reached (${String(retainedLimit)} jobs).`,
        'busy',
      );
    }
    jobs.remove(victim.id);
    this.dependencies.timer.cancel(victim.id);
    await victim.done;
    this.dependencies.timer.cancel(victim.id);
    await this.dependencies.cleaner.tolerate(
      async (): Promise<void> => await this.dependencies.store.remove(victim.statusPath),
    );
    await this.ensureCapacity(jobs, retainedLimit);
  }

  /**
   * Handles the schedule cleanup operation.
   *
   * @param jobs The jobs input.
   * @param job The job input.
   * @param ttlMs The ttl ms input.
   */
  public scheduleCleanup(
    jobs: JobRegistry,
    job: Ro<JobRecord>,
    ttlMs: number,
  ): void {
    this.dependencies.timer.schedule(job.id, ttlMs, (): void => {
      jobs.remove(job.id);
      this.pendingCleanups.add(
        this.dependencies.cleaner.tolerate(
          async (): Promise<void> => await this.dependencies.store.remove(job.statusPath),
        ),
      );
    });
  }

  /**
   * Handles the oldest finished job operation.
   *
   * @param jobs The jobs input.
   * @returns The resulting value.
   */
  private oldestFinishedJob(jobs: JobRegistry): Ro<JobRecord> | undefined {
    let oldest: Ro<JobRecord> | undefined = this.none;
    for (const job of jobs.list()) {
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

/**
 * Collaborators required by the retained job capacity policy.
 */
interface RetainedJobCapacityPolicyDependencies {
  readonly cleaner: Ro<CleanupErrorTolerator>;
  readonly store: Ro<AtomicJobStore>;
  readonly timer: Ro<RuntimeJobTimer>;
}
