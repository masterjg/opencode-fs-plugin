import type { DdCopyBudget } from './dd-copy-budget.js';
import type { DdCopyResult } from './dd-copy-result.js';

/** Intermediate dd transfer state before output formatting. */
export interface DdRunState {
  readonly block: number;
  readonly budget: DdCopyBudget;
  readonly copied: DdCopyResult;
}
