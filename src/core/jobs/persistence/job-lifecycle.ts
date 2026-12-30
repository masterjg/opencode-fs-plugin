import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import { AdmissionGate as JobAdmissionGate } from '@/core/jobs/capacity/admission-gate.js';
import type { Services as JobManagerServices } from '@/core/jobs/manager/services.js';
import { JobRecord } from '@/core/jobs/persistence/job-record.js';
import type { Registry as JobRegistry } from '@/core/jobs/persistence/registry.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import { randomUUID } from 'node:crypto';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Handles job admission, execution, persistence, and owned lookup.
 */
export class JobLifecycle {
  private readonly admissionGate: JobAdmissionGate = new JobAdmissionGate();

  private readonly dependencies: Ro<JobManagerServices>;

  private readonly jobs: JobRegistry;

  /**
   * Creates the job lifecycle instance.
   *
   * @param jobs The jobs input.
   * @param dependencies The dependencies input.
   */
  public constructor(jobs: JobRegistry, dependencies: Ro<JobManagerServices>) {
    this.dependencies = dependencies;
    this.jobs = jobs;
  }

  /**
   * Handles the admit operation.
   *
   * @param tool The tool input.
   * @param owner The owner input.
   * @returns The resulting value.
   */
  public async admit(tool: string, owner: string): Promise<JobRecord> {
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

  /**
   * Executes the job.
   *
   * @param jobId The job id input.
   * @param run The run input.
   */
  public async executeJob(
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

  /**
   * Handles the job for operation.
   *
   * @param id The id input.
   * @param owner The owner input.
   * @returns The resulting value.
   */
  public jobFor(id: string, owner: string): Ro<JobRecord> {
    const job: Ro<JobRecord> | undefined = this.jobs.get(id);
    if (job?.owner !== owner) {
      throw new FsError(`job not found: ${id}`, 'not-found');
    }
    return job;
  }

  /**
   * Handles the persist operation.
   *
   * @param job The job input.
   */
  public async persist(job: Ro<JobRecord>): Promise<void> {
    const status: JobStatus = this.dependencies.snapshotter.snapshot(job);
    await this.dependencies.store.write({
      ...status,
      ...typeof job.result === 'undefined' ? {} : { hasResult: true },
    });
  }

  /**
   * Handles the finish job operation.
   *
   * @param jobId The job id input.
   */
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
}
