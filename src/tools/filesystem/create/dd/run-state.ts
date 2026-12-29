import type { DdCopyBudget } from './copy/budget.js';
import type { DdCopyResult } from './copy/result.js';

/** Intermediate dd transfer state before output formatting. */
export interface DdRunState {
  readonly block: number;
  readonly budget: DdCopyBudget;
  readonly copied: DdCopyResult;
}
