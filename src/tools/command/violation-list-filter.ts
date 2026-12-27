import type { Ro } from '@/core/support/readonly/ro.js';
import type { Violation } from './violation.js';

/** Keeps only path and network violations that deserve reporting. */
export interface ViolationListFilter {
  readonly filter: (violations: Ro<readonly Violation[]>) => Violation[];
}
