import type { FileJob } from './file-job.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Copies one regular file according to copy job options. */
export interface FileCopier {
  readonly copyFile: (job: Ro<FileJob>) => Promise<number>;
}
