import type { AbortDetecting } from '../../core/runtime/abort/abort-detecting.js';
import type { AbortSignalChecking } from '../../core/runtime/abort/abort-signal-checking.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Throws an interrupted FsError when a command signal is aborted. */
export class AssertNotAborted implements AbortSignalChecking {
  private readonly aborts: Ro<AbortDetecting>;

  public constructor(aborts: Ro<AbortDetecting>) {
    this.aborts = aborts;
  }

  public check(signal: Ro<AbortSignal> | undefined): void {
    if (typeof signal !== 'undefined' && this.aborts.isAborted(signal)) {
      throw new FsError('exec interrupted.', 'interrupted');
    }
  }
}
