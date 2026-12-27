import type { ExecOutcome } from './exec-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SandboxBlockedChecker } from './sandbox-blocked-checker.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const SANDBOX_ERRORS: RegExp = /EACCES|EPERM|EROFS|Permission denied|Read-only file system/iu;

/** Detects sandbox denial from violations, exit code, and stderr text. */
export class IsSandboxBlocked implements SandboxBlockedChecker {
  private readonly pattern: RegExp = SANDBOX_ERRORS;

  public blocked(outcome: Ro<ExecOutcome>): boolean {
    if (outcome.violations.length > ZERO) {
      return true;
    }
    if (outcome.exitCode === ZERO) {
      return false;
    }
    return this.pattern.test(outcome.stderr.toString('utf8'));
  }
}
