import { CollectionSizes } from '@/core/collection-sizes.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import { ExitCodes } from '@/core/exit-codes.js';
import type { Ro } from '@/core/readonly/ro.js';

const SANDBOX_ERRORS: RegExp = /EACCES|EPERM|EROFS|Permission denied|Read-only file system/iu;

/**
 * Detects sandbox denial from violations, exit code, and stderr text.
 */
export class IsSandboxBlocked {
  private readonly pattern: RegExp = SANDBOX_ERRORS;

  /**
   * Handles the blocked operation.
   *
   * @param outcome The outcome input.
   * @returns The resulting value.
   */
  public blocked(outcome: Ro<ExecOutcome>): boolean {
    if (outcome.violations.length > CollectionSizes.empty) {
      return true;
    }
    if (outcome.exitCode === ExitCodes.success) {
      return false;
    }
    return this.pattern.test(outcome.stderr.toString('utf8'));
  }
}
