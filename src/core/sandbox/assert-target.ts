import { FsError } from '../support/errors/fs-error.js';
import { ZERO } from '../support/numbers/zero.js';

/** Rejects empty target paths and paths containing NUL bytes. */
export const assertTarget = function assertTarget(target: string): void {
  if (target.length === ZERO) {
    throw new FsError('Target path is empty.', 'empty');
  }
  if (target.includes('\0')) {
    throw new FsError('Target path contains a NUL byte.', 'invalid');
  }
};
