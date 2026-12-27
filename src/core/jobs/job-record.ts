import type { JobState } from './job-state.js';
import type { RenderedResult } from '../contracts/rendered-result.js';

/** Mutable internal record for one tracked background job. */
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
  readonly tool: string;
  writing?: Promise<void>;
}
