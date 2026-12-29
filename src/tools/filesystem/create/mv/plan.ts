import type { MvJob } from './job.js';

/** Complete mv plan containing validated move jobs. */
export interface MvPlan {
  readonly jobs: readonly MvJob[];
}
