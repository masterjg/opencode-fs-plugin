import * as path from 'node:path';
import { FsError } from '../support/errors/fs-error.js';
import type { JobManager } from './job-manager.js';
import type { JobManagerDependencies } from './job-manager-dependencies.js';
import type { JobRecord } from './job-record.js';
import type { JobStatus } from './job-status.js';
import type { JobWait } from './job-wait.js';
import { LOCAL_OWNER } from './local-owner.js';
import { NO_VALUE } from '../support/absent/no-value.js';
import { randomUUID } from 'node:crypto';
import type { RenderedResult } from '../contracts/rendered-result.js';
import type { Ro } from '../support/readonly/ro.js';
import { ZERO } from '../support/numbers/zero.js';

/** Persistent job manager owning lifecycle state, persistence, and retention. */
export class PersistentJobManager implements JobManager {
  private admission: Promise<void> = Promise.resolve();

  private readonly dependencies: Ro<JobManagerDependencies>;

  private readonly jobs: Map<string, JobRecord> = new Map<string, JobRecord>();

  private readonly pendingWrites: Set<Promise<void>> = new Set<Promise<void>>();

  public constructor(dependencies: Ro<JobManagerDependencies>) {
    this.dependencies = dependencies;
  }

  public cancel(id: string, owner: string = LOCAL_OWNER): JobStatus {
    const job: JobRecord = this.jobFor(id, owner);
    if (job.state === 'running') {
      job.controller.abort();
    }
    return this.dependencies.snapshotter.snapshot(job);
  }

  public async dispose(): Promise<void> {
    for (const job of this.jobs.values()) {
      this.dependencies.timer.cancel(job.id);
      if (job.state === 'running') {
        job.controller.abort();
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

  public list(owner: string = LOCAL_OWNER): JobStatus[] {
    return [...this.jobs.values()]
      .filter((job: Ro<JobRecord>): boolean => job.owner === owner)
      .sort((left: Ro<JobRecord>, right: Ro<JobRecord>): number => right.startedAt - left.startedAt)
      .map((job: Ro<JobRecord>): JobStatus => this.dependencies.snapshotter.snapshot(job));
  }

  public async start(
    tool: string,
    run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>,
    owner: string = LOCAL_OWNER,
  ): Promise<JobStatus> {
    const job: JobRecord = await this.admit(tool, owner);
    try {
      await this.persist(job);
    } catch (error: unknown) {
      this.jobs.delete(job.id);
      throw error;
    }
    job.done = this.executeJob(job.id, run);
    this.dependencies.timer.schedule(job.id, this.dependencies.limits.ttlMs, (): void => {
      job.controller.abort();
    });
    return this.dependencies.snapshotter.snapshot(job);
  }

  public status(id: string, owner: string = LOCAL_OWNER): JobStatus {
    return this.dependencies.snapshotter.snapshot(this.jobFor(id, owner));
  }

  public async wait(id: string, timeoutMs: number, owner: string = LOCAL_OWNER): Promise<JobWait> {
    const job: JobRecord = this.jobFor(id, owner);
    if (job.state !== 'running') {
      await job.done;
      return this.dependencies.waitResults.build(job, false);
    }
    await this.dependencies.waiter.wait(job, timeoutMs);
    const timedOut: boolean = this.dependencies.snapshotter.snapshot(job).state === 'running';
    return this.dependencies.waitResults.build(job, timedOut);
  }

  private async admit(tool: string, owner: string): Promise<JobRecord> {
    if (owner.length === ZERO) {
      throw new FsError('job owner is required.', 'invalid');
    }
    return await this.withAdmission(async (): Promise<JobRecord> => {
      this.dependencies.admission.assertCapacity(this.dependencies.counter.count(this.jobs));
      await this.dependencies.retention.ensureCapacity(
        this.jobs,
        this.dependencies.limits.retainedLimit,
      );
      const id: string = `job_${randomUUID()}`;
      const job: JobRecord = {
        controller: new AbortController(),
        done: Promise.resolve(),
        id,
        owner,
        startedAt: this.dependencies.limits.now(),
        state: 'running',
        statusPath: path.join(this.dependencies.store.directory, `${id}.json`),
        tool,
      };
      this.jobs.set(id, job);
      return job;
    });
  }

  private async executeJob(
    jobId: string,
    run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>,
  ): Promise<void> {
    const job: JobRecord | undefined = this.jobs.get(jobId);
    if (typeof job === 'undefined') {
      return;
    }
    try {
      const result: RenderedResult = await this.dependencies.executor.execute(
        run,
        job.controller.signal,
      );
      if (job.controller.signal.aborted) {
        job.state = 'cancelled';
      } else {
        job.state = 'completed';
        job.result = result;
      }
    } catch (error: unknown) {
      job.state = job.controller.signal.aborted ? 'cancelled' : 'failed';
      job.error = this.dependencies.errors.message(error);
    } finally {
      job.finishedAt = this.dependencies.limits.now();
      await this.finishJob(jobId);
    }
  }

  private async finishJob(jobId: string): Promise<void> {
    const live: JobRecord | undefined = this.jobs.get(jobId);
    if (typeof live === 'undefined') {
      return;
    }
    const write: Promise<void> = this.dependencies.cleaner.tolerate(
      async (): Promise<void> => await this.persist(live),
    );
    live.writing = write;
    await write;
    if (Object.is(this.jobs.get(jobId), live)) {
      this.dependencies.retention.scheduleCleanup(
        this.jobs,
        live,
        this.dependencies.limits.ttlMs,
      );
    }
  }

  private jobFor(id: string, owner: string): JobRecord {
    const job: JobRecord | undefined = this.jobs.get(id);
    if (job?.owner !== owner) {
      throw new FsError(`job not found: ${id}`, 'not-found');
    }
    return job;
  }

  private async persist(job: Ro<JobRecord>): Promise<void> {
    const status: JobStatus = this.dependencies.snapshotter.snapshot(job);
    await this.dependencies.store.write({
      ...status,
      ...typeof job.result === 'undefined' ? {} : { hasResult: true },
    });
  }

  private async withAdmission<T>(task: () => Promise<T>): Promise<T> {
    const gate: PromiseWithResolvers<undefined> = Promise.withResolvers<undefined>();
    const previous: Promise<void> = this.admission;
    this.admission = gate.promise;
    await previous;
    try {
      return await task();
    } finally {
      gate.resolve(NO_VALUE);
    }
  }
}
