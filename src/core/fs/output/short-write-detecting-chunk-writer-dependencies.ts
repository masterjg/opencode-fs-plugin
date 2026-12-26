import type { FsCallRunner } from '../paths/fs-call-runner.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Collaborators required by the short-write-detecting chunk writer. */
export interface ShortWriteDetectingChunkWriterDependencies {
  readonly calls: Ro<FsCallRunner>;
}
