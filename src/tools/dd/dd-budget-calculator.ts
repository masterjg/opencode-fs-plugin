import type { DdCopyBudget } from './dd-copy-budget.js';
import type { DdInput } from './dd-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Computes dd byte budgets from input options and block size. */
export interface DdBudgetCalculator {
  readonly budget: (input: Ro<DdInput>, block: number) => DdCopyBudget;
}
