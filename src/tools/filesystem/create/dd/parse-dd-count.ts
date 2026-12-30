import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Budget as DdCopyBudget } from '@/tools/filesystem/create/dd/copy/budget.js';
import type { Input as DdInput } from '@/tools/filesystem/create/dd/input.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Calculates dd byte budgets from parsed block counts.
 */
export class ParseDdCount {
  private readonly defaultBlockCount: number = CollectionSizes.empty;

  /**
   * Converts dd skip, seek, and count options into byte budgets.
   *
   * @param input The input argument.
   * @param block The block input.
   * @returns The resulting value.
   */
  public budget(input: Ro<DdInput>, block: number): DdCopyBudget {
    const maxBytes: number = typeof input.count === 'undefined'
      ? Number.POSITIVE_INFINITY
      : input.count * block;
    return {
      maxBytes,
      seekBytes: (input.seek ?? this.defaultBlockCount) * block,
      skipBytes: (input.skip ?? this.defaultBlockCount) * block,
    };
  }
}
