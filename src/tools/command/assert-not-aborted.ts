import type { AbortAsserter } from './abort-asserter.js';
import type { AbortDetector } from './abort-detector.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Throws an interrupted FsError when a command signal is aborted. */
export class AssertNotAborted implements AbortAsserter {
  private readonly aborts: Ro<AbortDetector>;

  public constructor(aborts: Ro<AbortDetector>) {
    this.aborts = aborts;
  }

  public assert(signal: Ro<AbortSignal>): void {
    if (this.aborts.isAborted(signal)) {
      throw new FsError('exec interrupted.', 'interrupted');
    }
  }
}
