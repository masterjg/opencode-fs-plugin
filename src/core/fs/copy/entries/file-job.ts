import type { Run as CopyRun } from '../operations/run.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** One regular-file copy job with source metadata. */
export interface FileJob extends CopyRun {
  readonly dest: string;
  readonly src: string;
  readonly stats: Ro<Stats>;
}
