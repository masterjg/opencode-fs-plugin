import * as path from 'node:path';
import { HEX_80, HEX_C0 } from './numbers-base.js';
import {
  KIBIBYTE,
  ONE,
  SIXTY,
  THOUSAND,
  ZERO,
} from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import { getRuntime } from './runtime.js';
import { isTruthy } from './truthy.js';
import { NO_VALUE } from './absent.js';
import type { RenderedResult } from './format.js';

export type JobState = 'running' | 'completed' | 'failed' | 'cancelled';

export interface JobStatus {
  readonly error?: string;
  readonly finishedAt?: number;
  readonly id: string;
  readonly startedAt: number;
  readonly state: JobState;
  readonly statusPath: string;
  readonly tool: string;
}

export interface JobWait {
  readonly result?: RenderedResult;
  readonly status: JobStatus;
  readonly timedOut: boolean;
}

export interface JobManagerOptions {
  readonly dir?: string;
  readonly limit?: number;

  /** Internal bound on one rendered result's content; not a plugin option. */
  readonly maxResultBytes?: number;
  readonly now?: () => number;

  /** Internal bound on retained finished jobs; not a plugin option. */
  readonly retainedLimit?: number;
  readonly ttlMs?: number;
}

export interface JobRecord {
  readonly controller: AbortController;
  done: Promise<void>;
  error?: string;
  finishedAt?: number;
  readonly id: string;

  /** Session that created the job; never exposed in snapshots. */
  readonly owner: string;
  result?: RenderedResult;
  readonly startedAt: number;
  state: JobState;
  readonly statusPath: string;
  timer?: NodeJS.Timeout;
  readonly tool: string;

  /** In-flight final status write; disposal waits for it before cleanup. */
  writing?: Promise<void>;
}

const DEFAULT_LIMIT: number = 8;
const DEFAULT_TTL_MS: number = SIXTY * SIXTY * THOUSAND;

/**
 * Finished jobs are kept so `fs.job wait` can return their results.
 * The TTL alone bounds time, not count, so a burst of quick jobs would retain
 * an unbounded number of results and status files. Keep a finite window and
 * evict the oldest finished job before admitting a new one.
 */
const DEFAULT_MAX_RETAINED_JOBS: number = 64;

/** One retained rendered result; larger text is truncated and binary is dropped. */
const DEFAULT_MAX_RESULT_BYTES: number = KIBIBYTE * KIBIBYTE;
export const TRUNCATION_MARKER: string = '\n[truncated]';

/**
 * Owner used by direct `JobManager` callers (unit tests and internal helpers).
 * The plugin always passes the originating host session id, so this namespace
 * cannot collide with a real `ses_…` session and never widens another caller's
 * view.
 */
export const LOCAL_OWNER: string = 'local';

/**
 * Swallows cleanup errors so background timers do not surface rejections.
 * @returns Undefined.
 */
export const ignoreCleanupError = (): undefined => NO_VALUE;

/**
 * Builds a public status snapshot for a job.
 * @param job - Job record.
 * @returns Public status.
 */
export const snapshot = function snapshot(job: DeepReadonly<JobRecord>): JobStatus {
  return {
    id: job.id,
    startedAt: job.startedAt,
    state: job.state,
    statusPath: job.statusPath,
    tool: job.tool,
    ...typeof job.finishedAt === 'undefined' ? {} : { finishedAt: job.finishedAt },
    ...typeof job.error === 'undefined' ? {} : { error: job.error },
  };
};

/**
 * Builds a wait result for a job.
 * @param job - Job record.
 * @param timedOut - Whether the wait timed out.
 * @returns The wait outcome with the rendered result when present.
 */
export const waitResult = function waitResult(job: DeepReadonly<JobRecord>, timedOut: boolean): JobWait {
  return {
    status: snapshot(job),
    timedOut,
    ...isTruthy(job.result) ? { result: job.result } : {},
  };
};

/** Limits and clock a `JobManager` runs with. */
export interface JobLimits {
  readonly limit: number;
  readonly maxResultBytes: number;
  readonly now: () => number;
  readonly retainedLimit: number;
  readonly ttlMs: number;
}

/**
 * Default job status directory: per-process under the system temp dir.
 * @returns The default job directory.
 */
export const defaultJobDir = function defaultJobDir(): string {
  return path.join(
    getRuntime().tmpdir(),
    'opencode',
    'fs-jobs',
    String(process.pid),
  );
};

/**
 * Resolves the configured limits against their defaults.
 * @param options - Manager options.
 * @returns Resolved job limits.
 */
export const resolveJobLimits = (options: JobManagerOptions): JobLimits => ({
  limit: options.limit ?? DEFAULT_LIMIT,
  maxResultBytes: options.maxResultBytes ?? DEFAULT_MAX_RESULT_BYTES,
  now: options.now ?? Date.now,
  retainedLimit: options.retainedLimit ?? DEFAULT_MAX_RETAINED_JOBS,
  ttlMs: options.ttlMs ?? DEFAULT_TTL_MS,
});

/**
 * Truncates text to a UTF-8 byte bound without splitting a code point.
 * @param text - Text to truncate.
 * @param maxBytes - Maximum encoded bytes.
 * @returns Truncated text.
 */
export const truncateUtf8 = function truncateUtf8(text: string, maxBytes: number): string {
  const bytes: Buffer<ArrayBuffer> = Buffer.from(text, 'utf8');
  let end: number = Math.min(bytes.length, maxBytes);
  while (end > ZERO) {
    const byte: number = Number(bytes[end]);
    if (byte < HEX_80 || byte >= HEX_C0) {
      break;
    }
    end -= ONE;
  }
  return bytes.subarray(ZERO, end).toString('utf8');
};

export { missingComponents } from './job-paths.js';
