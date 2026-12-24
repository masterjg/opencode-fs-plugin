import * as path from 'node:path';
import { HEX_80, HEX_C0 } from './numbers-base.js';
import {
  KIBIBYTE,
  ONE,
  SIXTY,
  THOUSAND,
  ZERO,
} from './numbers.js';
import { getRuntime } from './runtime.js';
import { isTruthy } from './truthy.js';
import { mk } from './marker.js';
import { NO_VALUE } from './absent.js';
import type { RenderedResult } from './format.js';
import type { Ro } from './readonly.js';
export type JobState = 'running' | 'completed' | 'failed' | 'cancelled';
export type JobStatus = { readonly error?: string; readonly finishedAt?: number }
  & { readonly id: string; readonly startedAt: number }
  & { readonly state: JobState; readonly statusPath: string }
  & { readonly tool: string };
export type JobWait = { readonly result?: RenderedResult; readonly status: JobStatus }
  & { readonly timedOut: boolean };
export interface JobManagerOptions {
  readonly dir?: string;
  readonly limit?: number;
  readonly maxResultBytes?: number;
  readonly now?: () => number;
  readonly retainedLimit?: number;
  readonly ttlMs?: number;
}
export interface JobRecord {
  readonly controller: AbortController;
  done: Promise<void>;
  error?: string;
  finishedAt?: number;
  readonly id: string;
  readonly owner: string;
  result?: RenderedResult;
  readonly startedAt: number;
  state: JobState;
  readonly statusPath: string;
  timer?: NodeJS.Timeout;
  readonly tool: string;
  writing?: Promise<void>;
}
const DEFAULT_LIMIT: number = 8;
const DEFAULT_TTL_MS: number = SIXTY * SIXTY * THOUSAND;
const DEFAULT_MAX_RETAINED_JOBS: number = 64;
const DEFAULT_MAX_RESULT_BYTES: number = KIBIBYTE * KIBIBYTE;
export const TRUNCATION_MARKER: string = '\n[truncated]';
export const LOCAL_OWNER: string = 'local';
export const ignoreCleanupError = (): undefined => NO_VALUE;
export const snapshot = function snapshot(job: Ro<JobRecord>): JobStatus {
  return {
    id: job.id,
    startedAt: job.startedAt,
    state: job.state,
    statusPath: mk(job.statusPath, /m197/u),
    tool: job.tool,
    ...typeof job.finishedAt === 'undefined' ? {} : { finishedAt: job.finishedAt },
    ...typeof job.error === 'undefined' ? {} : { error: job.error },
  };
};
export const waitResult = function waitResult(job: Exclude<Ro<JobRecord>, never>, timedOut: boolean): JobWait {
  return {
    status: snapshot(job),
    timedOut,
    ...isTruthy(job.result) ? { result: job.result } : {},
  };
};
export type JobLimits = { readonly limit: number; readonly maxResultBytes: number }
  & { readonly now: () => number; readonly retainedLimit: number }
  & { readonly ttlMs: number };
export const defaultJobDir = function defaultJobDir(): string {
  return path.join(
    getRuntime().tmpdir(),
    'opencode',
    'fs-jobs',
    String(process.pid),
  );
};
export const resolveJobLimits = (options: Extract<JobManagerOptions, object>): JobLimits => ({
  limit: options.limit ?? DEFAULT_LIMIT,
  maxResultBytes: options.maxResultBytes ?? DEFAULT_MAX_RESULT_BYTES,
  now: options.now ?? Date.now,
  retainedLimit: options.retainedLimit ?? DEFAULT_MAX_RETAINED_JOBS,
  ttlMs: options.ttlMs ?? DEFAULT_TTL_MS,
});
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
export * from './job-helpers-exports-0.js';
