import type { CopyRun } from '../operations/run.js';

/** One symbolic-link copy job. */
export interface LinkJob extends CopyRun {
  readonly dest: string;
  readonly src: string;
}
