import type { State as JobState } from '@/core/jobs/persistence/state.js';

/**
 * Public snapshot of a background job.
 */
export interface Status {
  readonly error?: string;
  readonly finishedAt?: number;
  readonly id: string;
  readonly startedAt: number;
  readonly state: JobState;
  readonly statusPath: string;
  readonly tool: string;
}
