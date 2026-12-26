import type { AbortSignalChecker } from './abort-signal-checker.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { Ro } from '../../support/readonly/ro.js';

const INTERRUPTED_MESSAGE = 'Operation interrupted.';

/** Default abort checker that raises a stable interrupted FsError. */
export class DefaultAbortSignalChecker implements AbortSignalChecker {
  private readonly message: string = INTERRUPTED_MESSAGE;

  public check(signal: Ro<AbortSignal> | undefined): void {
    if (signal?.aborted ?? false) {
      throw new FsError(this.message, 'interrupted');
    }
  }
}
