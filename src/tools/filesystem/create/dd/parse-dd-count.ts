import type { Budget as DdCopyBudget } from './copy/budget.js';
import type { Input as DdInput } from './input.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Calculates dd byte budgets from parsed block counts. */
export class ParseDdCount {
  private readonly zero: number = Digits.zero;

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
