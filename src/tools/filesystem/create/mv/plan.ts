import type { Job as MvJob } from './job.js';

/** Complete mv plan containing validated move jobs. */
export interface Plan {
  readonly jobs: readonly MvJob[];
}
