import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';

const INTERRUPTED_MESSAGE = 'Operation interrupted.';

/**
 * Abort checker that raises a stable interrupted FsError.
 */
export class FsAbortSignalChecker implements AbortSignalChecking {
  private readonly message: string = INTERRUPTED_MESSAGE;

  /**
   * Checks the configured value.
   *
   * @param signal The signal input.
   */
  public check(signal: Ro<AbortSignal> | undefined): void {
    if (signal?.aborted ?? false) {
      throw new FsError(this.message, 'interrupted');
    }
  }
}
