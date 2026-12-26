import { FsError } from '../../support/errors/fs-error.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Throws an interrupted FsError when an optional signal is already aborted. */
export const assertNotAborted = function assertNotAborted(signal: Ro<AbortSignal> | undefined): void {
  if (signal?.aborted ?? false) {
    throw new FsError('Operation interrupted.', 'interrupted');
  }
};
