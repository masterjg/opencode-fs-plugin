import type { CleanupErrorHandler } from './cleanup-error-handler.js';
import { NO_VALUE } from '../support/absent/no-value.js';

const IGNORED_ERROR: undefined = NO_VALUE;

/** Runs cleanup actions while swallowing non-fatal failures. */
export class CleanupErrorTolerator implements CleanupErrorHandler {
  private readonly ignored: undefined = IGNORED_ERROR;

  public async tolerate(action: () => Promise<void>): Promise<void> {
    try {
      await action();
      return this.ignored;
    } catch {
      return this.ignored;
    }
  }
}
