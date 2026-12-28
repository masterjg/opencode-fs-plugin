import type { CommandViolation } from './command-violation.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Keeps only path and network violations that deserve reporting. */
export interface ViolationListFilter {
  readonly filter: (violations: Ro<readonly CommandViolation[]>) => CommandViolation[];
}
