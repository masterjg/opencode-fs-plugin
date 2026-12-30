import { CollectionSizes } from '@/core/collection-sizes.js';
import type { CompareSortValues } from '@/tools/text/transform/sort/values/compare-sort-values.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Comparator as SortComparator } from '@/tools/text/transform/sort/comparator.js';
import type { CompareRequest as SortCompareRequest } from '@/tools/text/transform/sort/compare-request.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

const EQUAL_ORDER = 0;

/**
 * Compares sort rows using key specs or value modes.
 */
export class PrimaryComparer {
  private readonly comparator: Ro<SortComparator>;

  private readonly values: Ro<CompareSortValues>;

  /**
   * Creates the primary comparer instance.
   *
   * @param comparator The comparator input.
   * @param values The values input.
   */
  public constructor(comparator: Ro<SortComparator>, values: Ro<CompareSortValues>) {
    this.comparator = comparator;
    this.values = values;
  }

  /**
   * Handles the reverse for operation.
   *
   * @param spec The spec input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static reverseFor(spec: Ro<SortKeySpec>, input: Ro<SortInput>): boolean {
    if (spec.modifiers.has('r')) {
      return !(input.reverse ?? false);
    }
    return input.reverse ?? false;
  }

  /**
   * Compares the primary.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public compare(request: Ro<SortCompareRequest>): number {
    const {
      input,
      keys,
      left,
      right,
    } = request;
    if (typeof keys !== 'undefined' && keys.length > CollectionSizes.empty) {
      return this.compareKeys(
        left,
        right,
        keys,
        input,
      );
    }
    return this.values.compare(
      this.comparator.key(left, input),
      this.comparator.key(right, input),
      input,
    );
  }

  /**
   * Compares the keys.
   *
   * @param left The left input.
   * @param right The right input.
   * @param keys The keys input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private compareKeys(
    left: string,
    right: string,
    keys: Ro<SortKeySpec[]>,
    input: Ro<SortInput>,
  ): number {
    for (const spec of keys) {
      const value: number = this.keyOrder(
        left,
        right,
        spec,
        input,
      );
      if (value !== EQUAL_ORDER) {
        return value;
      }
    }
    return EQUAL_ORDER;
  }

  /**
   * Handles the key order operation.
   *
   * @param left The left input.
   * @param right The right input.
   * @param spec The spec input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private keyOrder(
    left: string,
    right: string,
    spec: Ro<SortKeySpec>,
    input: Ro<SortInput>,
  ): number {
    const value: number = this.values.compare(
      this.comparator.keyText(
        left,
        spec,
        input,
      ),
      this.comparator.keyText(
        right,
        spec,
        input,
      ),
      input,
      spec,
    );
    if (value === EQUAL_ORDER) {
      return EQUAL_ORDER;
    }
    return PrimaryComparer.reverseFor(spec, input) ? -value : value;
  }
}
