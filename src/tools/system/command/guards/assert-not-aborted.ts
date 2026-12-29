import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IsAborted } from '@/tools/system/command/guards/is-aborted.js';
import type { Ro } from '@/core/readonly/ro.js';

/** Throws an interrupted FsError when a command signal is aborted. */
export class AssertNotAborted implements AbortSignalChecking {
  private readonly aborts: IsAborted;

  public constructor(aborts: IsAborted) {
    this.aborts = aborts;
  }

  public check(signal: Ro<AbortSignal> | undefined): void {
    if (typeof signal !== 'undefined' && this.aborts.isAborted(signal)) {
      throw new FsError('exec interrupted.', 'interrupted');
    }
  }
}
