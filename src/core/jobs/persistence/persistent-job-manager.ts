import { JobLifecycle } from '@/core/jobs/persistence/job-lifecycle.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Services as JobManagerServices } from '@/core/jobs/manager/services.js';
import type { JobRecord } from '@/core/jobs/persistence/job-record.js';
import { Registry as JobRegistry } from '@/core/jobs/persistence/registry.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import { LOCAL_OWNER } from '@/core/jobs/persistence/local-owner.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Persistent job manager owning lifecycle state, persistence, and retention.
 */
export class PersistentJobManager implements JobManager {
  private readonly dependencies: Ro<JobManagerServices>;

  private readonly jobs: JobRegistry = new JobRegistry();

  private readonly lifecycle: JobLifecycle;

  private readonly pendingWrites: Set<Promise<void>> = new Set<Promise<void>>();

  /**
   * Creates the persistent job manager instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<JobManagerServices>) {
    this.dependencies = dependencies;
    this.lifecycle = new JobLifecycle(this.jobs, dependencies);
  }

  /**
   * Handles the cancel operation.
   *
   * @param id The id input.
   * @param owner The owner input.
   * @returns The resulting value.
   */
  public cancel(id: string, owner: string = LOCAL_OWNER): JobStatus {
    const job: Ro<JobRecord> = this.lifecycle.jobFor(id, owner);
    if (job.state === 'running') {
      job.cancel();
      job.abort();
    }
    return this.dependencies.snapshotter.snapshot(job);
  }

  /**
   * Handles the dispose operation.
   */
  public async dispose(): Promise<void> {
    for (const job of this.jobs.list()) {
      this.dependencies.timer.cancel(job.id);
      if (job.state === 'running') {
        job.abort();
      }
      if (typeof job.writing !== 'undefined') {
        this.pendingWrites.add(job.writing);
      }
    }
    this.jobs.clear();
    const pending: Promise<void>[] = [...this.pendingWrites];
    await Promise.all(pending);
    for (const write of pending) {
      this.pendingWrites.delete(write);
    }
  }

  /**
   * Handles the list operation.
   *
   * @param owner The owner input.
   * @returns The resulting value.
   */
  public list(owner: string = LOCAL_OWNER): JobStatus[] {
    return this.jobs.list()
      .filter((job: Ro<JobRecord>): boolean => job.owner === owner)
      .sort((left: Ro<JobRecord>, right: Ro<JobRecord>): number => right.startedAt - left.startedAt)
      .map((job: Ro<JobRecord>): JobStatus => this.dependencies.snapshotter.snapshot(job));
  }

  /**
   * Starts the configured value.
   *
   * @param tool The tool input.
   * @param run The run input.
   * @param owner The owner input.
   * @returns The resulting value.
   */
  public async start(
    tool: string,
    run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>,
    owner: string = LOCAL_OWNER,
  ): Promise<JobStatus> {
    const job: JobRecord = await this.lifecycle.admit(tool, owner);
    try {
      await this.lifecycle.persist(job);
    } catch (error: unknown) {
      this.jobs.remove(job.id);
      throw error;
    }
    job.begin(this.lifecycle.executeJob(job.id, run));
    this.dependencies.timer.schedule(job.id, this.dependencies.limits.ttlMs, (): void => {
      job.abort();
    });
    return this.dependencies.snapshotter.snapshot(job);
  }

  /**
   * Handles the status operation.
   *
   * @param id The id input.
   * @param owner The owner input.
   * @returns The resulting value.
   */
  public status(id: string, owner: string = LOCAL_OWNER): JobStatus {
    return this.dependencies.snapshotter.snapshot(this.lifecycle.jobFor(id, owner));
  }

  /**
   * Handles the wait operation.
   *
   * @param id The id input.
   * @param timeoutMs The timeout ms input.
   * @param owner The owner input.
   * @returns The resulting value.
   */
  public async wait(id: string, timeoutMs: number, owner: string = LOCAL_OWNER): Promise<JobWait> {
    const job: Ro<JobRecord> = this.lifecycle.jobFor(id, owner);
    if (job.state !== 'running') {
      await job.done;
      return this.dependencies.waitResults.build(job, false);
    }
    await this.dependencies.waiter.wait(job, timeoutMs);
    const timedOut: boolean = this.dependencies.snapshotter.snapshot(job).state === 'running';
    return this.dependencies.waitResults.build(job, timedOut);
  }
}
