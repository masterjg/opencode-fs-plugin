import { CollectionSizes } from '@/core/collection-sizes.js';
import type { CompareSortValues } from '@/tools/text/transform/sort/values/compare-sort-values.js';
import { NO_VALUE } from '@/core/no-value.js';
import { PrimaryComparer } from '@/tools/text/transform/sort/primary-comparer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Comparator as SortComparator } from '@/tools/text/transform/sort/comparator.js';
import type { CompareRequest as SortCompareRequest } from '@/tools/text/transform/sort/compare-request.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

interface UniqueRowsRequest {
  readonly input: Ro<SortInput>;
  readonly keys: Ro<SortKeySpec[]> | undefined;
  readonly rows: readonly string[];
}

const EQUAL_ORDER = 0;

/**
 * Compares and deduplicates sort rows by primary keys and value modes.
 */
export class ValueOrder {
  private readonly comparator: Ro<SortComparator>;

  private readonly primary: PrimaryComparer;

  /**
   * Creates the value order instance.
   *
   * @param comparator The comparator input.
   * @param values The values input.
   */
  public constructor(comparator: Ro<SortComparator>, values: Ro<CompareSortValues>) {
    this.comparator = comparator;
    this.primary = new PrimaryComparer(comparator, values);
  }

  /**
   * Compares two rows using keys, value modes, and whole-line fallback.
   *
   * @param left The left input.
   * @param right The right input.
   * @param input The input argument.
   * @param keys The keys input.
   * @returns The resulting value.
   */
  public compare(
    left: string,
    right: string,
    input: Ro<SortInput>,
    keys: Ro<SortKeySpec[]> | undefined,
  ): number {
    const hasKeys: boolean = typeof keys !== 'undefined' && keys.length > CollectionSizes.empty;
    const request: SortCompareRequest = {
      input,
      keys,
      left,
      right,
    };
    const primary: number = this.primary.compare(request);
    if (primary !== EQUAL_ORDER) {
      return hasKeys ? primary : this.comparator.applyReverse(primary, input);
    }
    return this.comparator.compareWholeLine(
      left,
      right,
      input,
    );
  }

  /**
   * Sorts rows stably and removes entries equal under the primary comparison.
   *
   * @param rows The rows input.
   * @param input The input argument.
   * @param keys The keys input.
   * @returns The resulting value.
   */
  public sortedRows(
    rows: readonly string[],
    input: Ro<SortInput>,
    keys: Ro<SortKeySpec[]> | undefined,
  ): string[] {
    const ordered: string[] = [...rows].sort(
      (left: string, right: string): number => this.compare(
        left,
        right,
        input,
        keys,
      ),
    );
    return input.unique ?? false
      ? this.uniqueRows({
        input,
        keys,
        rows: ordered,
      })
      : ordered;
  }

  /**
   * Handles the unique rows operation.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  private uniqueRows(request: Ro<UniqueRowsRequest>): string[] {
    const unique: string[] = [];
    let previous: string | undefined = NO_VALUE;
    for (const row of request.rows) {
      const differs: boolean = typeof previous === 'undefined'
        || this.primary.compare({
          input: request.input,
          keys: request.keys,
          left: previous,
          right: row,
        }) !== EQUAL_ORDER;
      if (differs) {
        unique.push(row);
      }
      previous = row;
    }
    return unique;
  }
}
