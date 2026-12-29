import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import { AdmissionGate as JobAdmissionGate } from '@/core/jobs/capacity/admission-gate.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Services as JobManagerServices } from '@/core/jobs/manager/services.js';
import { JobRecord } from '@/core/jobs/persistence/job-record.js';
import { Registry as JobRegistry } from '@/core/jobs/persistence/registry.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import { LOCAL_OWNER } from '@/core/jobs/persistence/local-owner.js';
import { randomUUID } from 'node:crypto';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';

/** Persistent job manager owning lifecycle state, persistence, and retention. */
export class PersistentJobManager implements JobManager {
  private readonly admissionGate: JobAdmissionGate = new JobAdmissionGate();

  private readonly dependencies: Ro<JobManagerServices>;

  private readonly jobs: JobRegistry = new JobRegistry();

  private readonly pendingWrites: Set<Promise<void>> = new Set<Promise<void>>();

  public constructor(dependencies: Ro<JobManagerServices>) {
    this.dependencies = dependencies;
  }

  public cancel(id: string, owner: string = LOCAL_OWNER): JobStatus {
    const job: Ro<JobRecord> = this.jobFor(id, owner);
    if (job.state === 'running') {
      job.cancel();
      job.abort();
    }
    return this.dependencies.snapshotter.snapshot(job);
  }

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

  public list(owner: string = LOCAL_OWNER): JobStatus[] {
    return this.jobs.list()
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
      this.jobs.remove(job.id);
      throw error;
    }
    job.begin(this.executeJob(job.id, run));
    this.dependencies.timer.schedule(job.id, this.dependencies.limits.ttlMs, (): void => {
      job.abort();
    });
    return this.dependencies.snapshotter.snapshot(job);
  }

  public status(id: string, owner: string = LOCAL_OWNER): JobStatus {
    return this.dependencies.snapshotter.snapshot(this.jobFor(id, owner));
  }

  public async wait(id: string, timeoutMs: number, owner: string = LOCAL_OWNER): Promise<JobWait> {
    const job: Ro<JobRecord> = this.jobFor(id, owner);
    if (job.state !== 'running') {
      await job.done;
      return this.dependencies.waitResults.build(job, false);
    }
    await this.dependencies.waiter.wait(job, timeoutMs);
    const timedOut: boolean = this.dependencies.snapshotter.snapshot(job).state === 'running';
    return this.dependencies.waitResults.build(job, timedOut);
  }

  private async admit(tool: string, owner: string): Promise<JobRecord> {
    if (owner.length === CollectionSizes.empty) {
      throw new FsError('job owner is required.', 'invalid');
    }
    return await this.admissionGate.run(async (): Promise<JobRecord> => {
      this.dependencies.admission.assertCapacity(this.dependencies.counter.count(this.jobs));
      await this.dependencies.retention.ensureCapacity(
        this.jobs,
        this.dependencies.limits.retainedLimit,
      );
      const id: string = `job_${randomUUID()}`;

      const job: JobRecord = new JobRecord({
        id,
        owner,
        startedAt: this.dependencies.limits.now(),
        statusPath: path.join(this.dependencies.store.directory, `${id}.json`),
        tool,
      });
      this.jobs.add(job);
      return job;
    });
  }

  private async executeJob(
    jobId: string,
    run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>,
  ): Promise<void> {
    const job: Ro<JobRecord> | undefined = this.jobs.get(jobId);
    if (typeof job === 'undefined') {
      return;
    }
    try {
      const result: RenderedResult = await this.dependencies.executor.execute(
        run,
        job.signal,
      );
      if (job.signal.aborted) {
        job.cancel();
      } else {
        job.complete(result);
      }
    } catch (error: unknown) {
      job.fail(
        this.dependencies.errors.message(error),
        job.signal.aborted,
      );
    } finally {
      job.markFinished(this.dependencies.limits.now());
      await this.finishJob(jobId);
    }
  }

  private async finishJob(jobId: string): Promise<void> {
    const live: Ro<JobRecord> | undefined = this.jobs.get(jobId);
    if (typeof live === 'undefined') {
      return;
    }
    const write: Promise<void> = this.dependencies.cleaner.tolerate(
      async (): Promise<void> => await this.persist(live),
    );
    live.trackWrite(write);
    await write;
    if (Object.is(this.jobs.get(jobId), live)) {
      this.dependencies.retention.scheduleCleanup(
        this.jobs,
        live,
        this.dependencies.limits.ttlMs,
      );
    }
  }

  private jobFor(id: string, owner: string): Ro<JobRecord> {
    const job: Ro<JobRecord> | undefined = this.jobs.get(id);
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
}
