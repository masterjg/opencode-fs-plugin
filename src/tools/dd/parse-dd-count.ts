import type { DdBudgetCalculator } from './dd-budget-calculator.js';
import type { DdCopyBudget } from './dd-copy-budget.js';
import type { DdInput } from './dd-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Calculates dd byte budgets from parsed block counts. */
export class ParseDdCount implements DdBudgetCalculator {
  private readonly zero: number = ZERO;

  /** Converts dd skip, seek, and count options into byte budgets. */
  public budget(input: Ro<DdInput>, block: number): DdCopyBudget {
    const maxBytes: number = typeof input.count === 'undefined'
      ? Number.POSITIVE_INFINITY
      : input.count * block;
    return {
      maxBytes,
      seekBytes: (input.seek ?? this.zero) * block,
      skipBytes: (input.skip ?? this.zero) * block,
    };
  }
}
