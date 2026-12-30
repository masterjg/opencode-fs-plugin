
import { NO_VALUE } from '@/core/no-value.js';

const IGNORED_ERROR: undefined = NO_VALUE;

/**
 * Runs cleanup actions while swallowing non-fatal failures.
 */
export class CleanupErrorTolerator {
  private readonly ignored: undefined = IGNORED_ERROR;

  /**
   * Handles the tolerate operation.
   *
   * @param action The action input.
   * @returns The resulting value.
   */
  public async tolerate(action: () => Promise<void>): Promise<void> {
    try {
      await action();
      return this.ignored;
    } catch {
      return this.ignored;
    }
  }
}
