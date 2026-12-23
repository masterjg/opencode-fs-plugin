import * as path from 'node:path';
import {
  ignoreCleanupError,
  type JobRecord,
  type JobState,
  missingComponents,
  truncateUtf8,
  TRUNCATION_MARKER,
} from './job-helpers.js';
import { OCTAL_600, OCTAL_700 } from './numbers-base.js';
import {
  ONE,
  SIX,
  ZERO,
} from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import { isTruthy } from './truthy.js';
import { randomBytes } from 'node:crypto';
import type { RenderedResult } from './format.js';
type TimerArmer = (
  jobs: DeepReadonly<Map<string, JobRecord>>,
  jobId: string,
  ttlMs: number,
) => void;

/** Finds a job visible to its owner. @param jobs - Job map. @param id - Job id. @param owner - Session owner. @returns The job record. */
export const requireJob = (jobs: DeepReadonly<Map<string, JobRecord>>, id: string, owner: string): JobRecord => {
  const job: JobRecord | undefined = jobs.get(id);
  if (job?.owner !== owner) {
    throw new FsError(`job not found: ${id}`, 'not-found');
  }
  return job;
};

/** Finds the oldest finished job. @param jobs - Job map. @returns Oldest finished job, if any. */
const oldestFinished = (jobs: DeepReadonly<Map<string, JobRecord>>): JobRecord | undefined => {
  let oldest: JobRecord | undefined;
  for (const job of jobs.values()) {
    if (job.state === 'running') {
      continue;
    }
    if (typeof oldest === 'undefined' || Number(job.finishedAt) < Number(oldest.finishedAt)) {
      oldest = job;
    }
  }
  return oldest;
};

/** Counts running jobs. @param jobs - Job map. @returns Number of running jobs. */
export const runningCount = (jobs: DeepReadonly<Map<string, JobRecord>>): number => {
  let count: number = ZERO;
  for (const job of jobs.values()) {
    if (job.state === 'running') {
      count += ONE;
    }
  }
  return count;
};

/** Evicts oldest finished jobs until one slot remains. @param jobs - Job map. @param retainedLimit - Maximum retained jobs. @returns Resolves when capacity is available. */
export const ensureCapacity = async (
  jobs: DeepReadonly<Map<string, JobRecord>>,
  retainedLimit: number,
): Promise<void> => {
  if (jobs.size < retainedLimit) {
    return;
  }
  const victim: JobRecord | undefined = oldestFinished(jobs);
  if (typeof victim === 'undefined') {
    throw new FsError(`background job retention limit reached (${String(retainedLimit)} jobs).`, 'busy');
  }
  jobs.delete(victim.id);
  clearTimeout(victim.timer);
  await victim.done;
  clearTimeout(victim.timer);
  await fs.rm(victim.statusPath, { force: true }).catch(ignoreCleanupError);
  await ensureCapacity(jobs, retainedLimit);
};

/** Creates or validates the status directory. @param dir - Status directory. @returns Resolves when the directory is ready. */
const ensureDir = async (dir: string): Promise<void> => {
  const absolute: string = path.resolve(dir);
  const root: string = path.parse(absolute).root;
  if (absolute === root) {
    throw new FsError(`job directory must not be the filesystem root: ${absolute}`, 'invalid');
  }
  if (await missingComponents(root, absolute)) {
    await fs.mkdir(absolute, { mode: OCTAL_700, recursive: true });
  }
  await fs.chmod(absolute, OCTAL_700);
};

/** Serializes one job status file. @param dir - Status directory. @param job - Job record. @returns Resolves once written. */
export const writeJob = async (dir: string, job: DeepReadonly<JobRecord>): Promise<void> => {
  await ensureDir(dir);
  const temp: string = `${job.statusPath}.${String(process.pid)}.${randomBytes(SIX).toString('hex')}.tmp`;
  const payload: {
    finishedAt?: number;
    hasResult?: boolean;
    id: string;
    startedAt: number;
    state: JobState;
    tool: string;
  } = {
    id: job.id,
    startedAt: job.startedAt,
    state: job.state,
    tool: job.tool,
    ...typeof job.finishedAt === 'undefined' ? {} : { finishedAt: job.finishedAt },
    ...isTruthy(job.result) ? { hasResult: true } : {},
  };
  await fs.writeFile(temp, `${JSON.stringify(payload)}\n`, {
    encoding: 'utf8',
    flag: 'wx',
    mode: OCTAL_600,
  });
  await fs.chmod(temp, OCTAL_600);
  await fs.rename(temp, job.statusPath);
};

/** Truncates a rendered result if it exceeds the byte cap. @param result - Rendered result. @param maxResultBytes - Maximum bytes. @returns Possibly truncated result. */
export const boundResult = (result: DeepReadonly<RenderedResult>, maxResultBytes: number): RenderedResult => {
  const bytes: number = Buffer.byteLength(result.content, 'utf8');
  if (bytes <= maxResultBytes) {
    return result;
  }
  const metadata: { originalBytes: number; truncated: boolean } = {
    ...result.metadata,
    originalBytes: bytes,
    truncated: true,
  };
  if (result.metadata.encoding === 'base64') {
    return { content: '', metadata };
  }
  const limit: number = Math.max(ZERO, maxResultBytes - Buffer.byteLength(TRUNCATION_MARKER, 'utf8'));
  return { content: `${truncateUtf8(result.content, limit)}${TRUNCATION_MARKER}`, metadata };
};
type TimerFire = (job: DeepReadonly<JobRecord>) => void;

/** Arms the per-job timer, replacing any prior one when asked. @param jobs - Job map. @param jobId - Job id. @param ttlMs - Timer delay. @param fire - Callback receiving the job. @param clear - Clear an existing timer first. */
const armTimer = (
  jobs: DeepReadonly<Map<string, JobRecord>>,
  jobId: string,
  ttlMs: number,
  fire: TimerFire,
  clear: boolean,
): void => {
  const job: JobRecord | undefined = jobs.get(jobId);
  if (typeof job === 'undefined') {
    return;
  }
  if (clear) {
    clearTimeout(job.timer);
  }
  job.timer = setTimeout((): void => {
    fire(job);
  }, ttlMs);
  job.timer.unref();
};

/** Arms a cleanup timer for a job. @param jobs - Job map. @param jobId - Job id. @param ttlMs - Retention time. */
export const armCleanup: TimerArmer = (jobs, jobId, ttlMs) =>
  armTimer(
    jobs,
    jobId,
    ttlMs,
    (job: DeepReadonly<JobRecord>): void => {
      jobs.delete(job.id);
      fs.rm(job.statusPath, { force: true }).catch(ignoreCleanupError);
    },
    true,
  );

/** Arms the running deadline timer for a job. @param jobs - Job map. @param jobId - Job id. @param ttlMs - Running deadline. */
export const armRunningDeadline: TimerArmer = (jobs, jobId, ttlMs) =>
  armTimer(
    jobs,
    jobId,
    ttlMs,
    (job: DeepReadonly<JobRecord>): void => {
      job.controller.abort();
    },
    false,
  );
