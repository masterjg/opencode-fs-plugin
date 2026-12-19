import * as path from "node:path";
import { armRunningDeadline, ensureCapacity, requireJob, runningCount, writeJob } from "./job-store-ops.js";
import {
  defaultJobDir,
  ignoreCleanupError,
  type JobLimits,
  type JobManagerOptions,
  type JobRecord,
  type JobStatus,
  type JobWait,
  LOCAL_OWNER,
  resolveJobLimits,
  snapshot,
  waitResult,
} from "./job-helpers.js";
import type { DeepReadonly } from "./readonly.js";
import { executeJob } from "./job-exec-ops.js";
import { FsError } from "./errors.js";
import { randomUUID } from "node:crypto";
import type { RenderedResult } from "./format.js";
import { ZERO } from "./numbers.js";

export type { JobManagerOptions, JobStatus, JobWait };

/**
 * Tracks background jobs and their result files.
 */
export class JobManager {
  /** Serializes admission so concurrent starts cannot overrun either cap. */
  private admission: Promise<void> = Promise.resolve();
  private readonly dir: string;
  private readonly jobs: Map<string, JobRecord> = new Map<string, JobRecord>();
  private readonly limit: number;
  private readonly maxResultBytes: number;
  private readonly now: () => number;
  private readonly pendingWrites: Set<Promise<void>> = new Set<Promise<void>>();
  private readonly retainedLimit: number;
  private readonly ttlMs: number;

  /** @param options - Manager options. */
  public constructor(options: JobManagerOptions = {}) {
    const limits: JobLimits = resolveJobLimits(options);
    this.dir = options.dir ?? defaultJobDir();
    this.limit = limits.limit;
    this.ttlMs = limits.ttlMs;
    this.retainedLimit = limits.retainedLimit;
    this.maxResultBytes = limits.maxResultBytes;
    this.now = limits.now;
  }

  /** Cancels a running job. @param id - Job id. @param owner - Session owner. @returns Current status. */
  public cancel(id: string, owner: string = LOCAL_OWNER): JobStatus {
    const job: JobRecord = requireJob(this.jobs, id, owner);
    if (job.state === "running") {job.controller.abort();}
    return snapshot(job);
  }

  /**
   * Disposes all jobs and waits for pending status writes.
   *
   * @returns Resolves after pending writes settle.
   */
  public async dispose(): Promise<void> {
    for (const job of this.jobs.values()) {
      clearTimeout(job.timer);
      if (job.state === "running") {job.controller.abort();}
      if (typeof job.writing !== "undefined") {this.pendingWrites.add(job.writing);}
    }
    this.jobs.clear();
    const pending: Promise<void>[] = [...this.pendingWrites];
    await Promise.all(pending);
    for (const write of pending) {this.pendingWrites.delete(write);}
  }

  /**
   * Lists jobs owned by a session.
   *
   * @param owner - Session owner.
   * @returns Job statuses, newest first.
   */
  public list(owner: string = LOCAL_OWNER): JobStatus[] {
    return [...this.jobs.values()]
      .filter((job: DeepReadonly<JobRecord>) : boolean => job.owner === owner)
      .sort((left: DeepReadonly<JobRecord>, right: DeepReadonly<JobRecord>) : number => right.startedAt - left.startedAt)
      .map((job: DeepReadonly<JobRecord>) : JobStatus => snapshot(job));
  }

  /**
   * Starts a background job.
   *
   * @param tool - Tool name.
   * @param run - Job body.
   * @param owner - Session owner.
   * @returns Initial status.
   */
  public async start(
    tool: string,
    run: (signal: DeepReadonly<AbortSignal>) => Promise<RenderedResult>,
    owner: string = LOCAL_OWNER,
  ): Promise<JobStatus> {
    const job: JobRecord = await this.admit(tool, owner);
    try {
      await writeJob(this.dir, job);
    } catch (error: unknown) {
      this.jobs.delete(job.id);
      throw error;
    }
    job.done = executeJob(this.jobs, job.id, run, { dir: this.dir, maxResultBytes: this.maxResultBytes, now: this.now, ttlMs: this.ttlMs });
    armRunningDeadline(this.jobs, job.id, this.ttlMs);
    return snapshot(job);
  }

  /**
   * Returns one job status.
   *
   * @param id - Job id.
   * @param owner - Session owner.
   * @returns Current status.
   */
  public status(id: string, owner: string = LOCAL_OWNER): JobStatus {
    return snapshot(requireJob(this.jobs, id, owner));
  }

  /**
   * Waits for a job to finish or timeout.
   *
   * @param id - Job id.
   * @param timeoutMs - Maximum wait.
   * @param owner - Session owner.
   * @returns Wait result.
   */
  public async wait(id: string, timeoutMs: number, owner: string = LOCAL_OWNER): Promise<JobWait> {
    const job: JobRecord = requireJob(this.jobs, id, owner);
    if (job.state !== "running") {
      await job.done;
      return waitResult(job, false);
    }
    await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void) : void => {
      const timer: NodeJS.Timeout = setTimeout(resolve, timeoutMs);
      const finish = (): void => {
        clearTimeout(timer);
        resolve();
      };
      job.done.then(finish, finish).catch(ignoreCleanupError);
    });
    return waitResult(job, snapshot(job).state === "running");
  }

  /**
   * Reserves running and retained capacity under an admission lock.
   *
   * @param tool - Tool name.
   * @param owner - Session owner.
   * @returns New job record.
   */
  private async admit(tool: string, owner: string): Promise<JobRecord> {
    if (owner.length === ZERO) {throw new FsError("job owner is required.", "invalid");}
    return await this.withAdmission(async () : Promise<JobRecord> => {
      if (runningCount(this.jobs) >= this.limit) {
        throw new FsError(`background job limit reached (${String(this.limit)} running).`, "busy");
      }
      await ensureCapacity(this.jobs, this.retainedLimit);
      const id: string = `job_${randomUUID()}`;
      const job: JobRecord = {
        controller: new AbortController(),
        done: Promise.resolve(),
        id,
        owner,
        startedAt: this.now(),
        state: "running",
        statusPath: path.join(this.dir, `${id}.json`),
        tool,
      };
      this.jobs.set(id, job);
      return job;
    });
  }

  /**
   * Runs an admission task serially.
   *
   * @param task - Task to run.
   * @returns Task result.
   */
  private async withAdmission<T>(task: () => Promise<T>): Promise<T> {
    const previous: Promise<void> = this.admission;
    let release!: () => void;
    this.admission = new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void) : void => {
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
