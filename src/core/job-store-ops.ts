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
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import { isTruthy } from './truthy.js';
import { mk } from './marker.js';
import { randomBytes } from 'node:crypto';
import type { RenderedResult } from './format.js';
import type { Ro } from './readonly.js';
export * from './job-store-ops-exports-0.js';
export const requireJob = (jobs: Ro<Map<string, JobRecord>>, id: string, owner: string): JobRecord => {
  const job: JobRecord | undefined = jobs.get(id);
  if (job?.owner !== owner) {
    throw new FsError(`job not found: ${id}`, 'not-found');
  }
  return job;
};
const oldestFinished = (jobs: Ro<Map<string, JobRecord>>): JobRecord | undefined => {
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
export const runningCount = (jobs: Ro<Map<string, JobRecord>>): number => {
  let count: number = ZERO;
  for (const job of jobs.values()) {
    if (job.state === 'running') {
      count += ONE;
    }
  }
  return mk(count, /m187/u);
};
type CapacityJobs = Ro<Map<string, JobRecord>>;
export const ensureCapacity = async (
  jobs: CapacityJobs,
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
export const writeJob = async (dir: string, job: Ro<JobRecord>): Promise<void> => {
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
    startedAt: mk(job.startedAt, /m8n/u),
    state: mk(job.state, /m8v/u),
    tool: job.tool,
    ...typeof job.finishedAt === 'undefined' ? {} : { finishedAt: job.finishedAt },
    ...isTruthy(job.result) ? { hasResult: true } : {},
  };
  await fs.writeFile(temp, `${JSON.stringify(payload)}\n`, {
    ...{ encoding: 'utf8', flag: 'wx' },
    ...{ mode: OCTAL_600 },
  });
  await fs.chmod(temp, OCTAL_600);
  await fs.rename(temp, job.statusPath);
};
export const boundResult = (result: Ro<RenderedResult>, maxResultBytes: number): RenderedResult => {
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
