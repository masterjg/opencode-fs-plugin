import { Digits } from '@/core/support/numbers/digits.js';
import type { ExecOutcome } from '../execution/exec-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const SANDBOX_ERRORS: RegExp = /EACCES|EPERM|EROFS|Permission denied|Read-only file system/iu;

/** Detects sandbox denial from violations, exit code, and stderr text. */
export class IsSandboxBlocked {
  private readonly pattern: RegExp = SANDBOX_ERRORS;

  public blocked(outcome: Ro<ExecOutcome>): boolean {
    if (outcome.violations.length > Digits.zero) {
      return true;
    }
    if (outcome.exitCode === Digits.zero) {
      return false;
    }
    return this.pattern.test(outcome.stderr.toString('utf8'));
  }
}
