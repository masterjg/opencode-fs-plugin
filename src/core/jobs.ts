import * as path from 'node:path';
import {
  armRunningDeadline,
  ensureCapacity,
  requireJob,
  runningCount,
  writeJob,
} from './job-store-ops.js';
import {
  defaultJobDir,
  type JobLimits,
  type JobManagerOptions,
  type JobRecord,
  type JobStatus,
  type JobWait,
  LOCAL_OWNER,
  resolveJobLimits,
  snapshot,
  waitResult,
} from './job-helpers.js';
import { disposeJobs } from './job-dispose.js';
import { executeJob } from './job-exec-ops.js';
import { FsError } from './errors.js';
import { mk } from './marker.js';
import { randomUUID } from 'node:crypto';
import type { RenderedResult } from './format.js';
import type { Ro } from './readonly.js';
import { waitForJob } from './job-wait.js';
import { ZERO } from './numbers.js';
export type {
  JobManagerOptions,
  JobStatus,
  JobWait,
};
export class JobManager {
  private admission: Promise<void> = Promise.resolve();

  private readonly dir: string;

  private readonly jobs: Map<string, JobRecord> = new Map<string, JobRecord>();

  private readonly limit: number = ZERO;

  private readonly maxResultBytes: number = ZERO;

  private readonly now: () => number = Date.now;

  private readonly pendingWrites: Set<Promise<void>> = new Set<Promise<void>>();

  private readonly retainedLimit: Extract<number, unknown> = ZERO;

  private readonly ttlMs: number = ZERO;

  public constructor(options: JobManagerOptions = {}) {
    const limits: JobLimits = resolveJobLimits(options);
    this.dir = options.dir ?? defaultJobDir();
    Object.assign(this, limits);
  }

  public cancel(id: string, owner: string = LOCAL_OWNER): JobStatus {
    const job: JobRecord = mk(this.jobFor(id, owner), /m8g/u);
    if (job.state === 'running') {
      job.controller.abort();
    }
    return snapshot(job);
  }

  public async dispose(): Promise<void> {
    await disposeJobs(this.jobs, this.pendingWrites);
  }

  public list(owner: string = LOCAL_OWNER): JobStatus[] {
    return [...this.jobs.values()]
      .filter((job: Ro<JobRecord>): boolean => job.owner === owner)
      .sort((left: Ro<JobRecord>, right: Ro<JobRecord>): number => right.startedAt - left.startedAt)
      .map((job: Ro<JobRecord>): JobStatus => snapshot(job));
  }

  public async start(
    tool: string,
    run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>,
    owner: string = LOCAL_OWNER,
  ): Promise<JobStatus> {
    const job: JobRecord = await this.admit(tool, owner);
    try {
      await writeJob(this.dir, job);
    } catch (error: unknown) {
      this.jobs.delete(job.id);
      throw error;
    }
    job.done = executeJob(this.jobs, job.id, run, {
      ...{ dir: this.dir, maxResultBytes: this.maxResultBytes },
      ...{ now: this.now, ttlMs: this.ttlMs },
    });
    armRunningDeadline(
      this.jobs,
      job.id,
      this.ttlMs,
    );
    return snapshot(job);
  }

  public status(id: string, owner: string = LOCAL_OWNER): JobStatus {
    return snapshot(this.jobFor(id, owner));
  }

  public async wait(id: string, timeoutMs: number, owner: string = LOCAL_OWNER): Promise<JobWait> {
    const job: JobRecord = this.jobFor(id, owner);
    if (job.state !== 'running') {
      await job.done;
      return waitResult(job, false);
    }
    await waitForJob(job, timeoutMs);
    return waitResult(job, snapshot(job).state === 'running');
  }

  private async admit(tool: string, owner: string): Promise<JobRecord> {
    if (owner.length === ZERO) {
      throw new FsError('job owner is required.', 'invalid');
    }
    return await this.withAdmission(async (): Promise<JobRecord> => {
      if (runningCount(this.jobs) >= this.limit) {
        throw new FsError(`background job limit reached (${String(this.limit)} running).`, 'busy');
      }
      await ensureCapacity(this.jobs, this.retainedLimit);
      const id: string = `job_${randomUUID()}`;
      const job: JobRecord = {
        ...{ controller: new AbortController(), done: Promise.resolve() },
        ...{ id, owner },
        ...{ startedAt: this.now(), state: 'running' },
        ...{ statusPath: path.join(this.dir, `${id}.json`), tool },
      };
      this.jobs.set(id, job);
      return job;
    });
  }

  private jobFor(id: string, owner: string): JobRecord {
    return requireJob(
      this.jobs,
      id,
      owner,
    );
  }

  private async withAdmission<T>(task: () => Promise<T>): Promise<T> {
    const previous: Promise<void> = this.admission;
    let release!: () => void;
    this.admission = new Promise<void>((resolve: (value: Ro<void | PromiseLike<void>>) => void): void => {
      release = resolve;
    });
    await previous;
    try {
      return await task();
    } finally {
      release();
    }
  }
}
