import type { ExecOutcome } from './exec-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Detects whether a command outcome indicates sandbox denial. */
export interface SandboxBlockedChecker {
  readonly blocked: (outcome: Ro<ExecOutcome>) => boolean;
}
