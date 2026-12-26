import type { JobState } from './job-state.js';

/** Public snapshot of a background job. */
export interface JobStatus {
  readonly error?: string;
  readonly finishedAt?: number;
  readonly id: string;
  readonly startedAt: number;
  readonly state: JobState;
  readonly statusPath: string;
  readonly tool: string;
}
