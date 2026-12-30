import type { Run as CopyRun } from '@/core/fs/copy/operations/run.js';

/**
 * One symbolic-link copy job.
 */
export interface LinkJob extends CopyRun {
  readonly dest: string;
  readonly src: string;
}
