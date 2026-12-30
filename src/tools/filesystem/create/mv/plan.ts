import type { Job as MvJob } from '@/tools/filesystem/create/mv/job.js';

/**
 * Complete mv plan containing validated move jobs.
 */
export interface Plan {
  readonly jobs: readonly MvJob[];
}
