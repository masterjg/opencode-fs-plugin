import type { MvJob } from './mv-job.js';

/** Complete mv plan containing validated move jobs. */
export interface MvPlan {
  readonly jobs: readonly MvJob[];
}
