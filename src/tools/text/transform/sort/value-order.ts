import { CollectionSizes } from '@/core/collection-sizes.js';
import type { CompareSortValues } from '@/tools/text/transform/sort/values/compare-sort-values.js';
import { NO_VALUE } from '@/core/no-value.js';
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

/** Compares and deduplicates sort rows by primary keys and value modes. */
export class ValueOrder {
  private readonly comparator: Ro<SortComparator>;

  private readonly values: Ro<CompareSortValues>;

  public constructor(comparator: Ro<SortComparator>, values: Ro<CompareSortValues>) {
    this.comparator = comparator;
    this.values = values;
  }

  private static reverseFor(spec: Ro<SortKeySpec>, input: Ro<SortInput>): boolean {
    if (spec.modifiers.has('r')) {
      return !(input.reverse ?? false);
    }
    return input.reverse ?? false;
  }

  /** Compares two rows using keys, value modes, and whole-line fallback. */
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

    const primary: number = this.comparePrimary(request);
    if (primary !== EQUAL_ORDER) {
      return hasKeys ? primary : this.comparator.applyReverse(primary, input);
    }
    return this.comparator.compareWholeLine(
      left,
      right,
      input,
    );
  }

  /** Sorts rows stably and removes entries equal under the primary comparison. */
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

  private comparePrimary(request: Ro<SortCompareRequest>): number {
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
    return ValueOrder.reverseFor(spec, input) ? -value : value;
  }

  private uniqueRows(request: Ro<UniqueRowsRequest>): string[] {
    const unique: string[] = [];
    let previous: string | undefined = NO_VALUE;
    for (const row of request.rows) {
      const differs: boolean = typeof previous === 'undefined'
        || this.comparePrimary({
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
