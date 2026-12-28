import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CompareSortValues } from './compare-sort-values.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ParseSortKey } from './parse-sort-key.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortComparator } from './sort-comparator.js';
import type { SortCompareRequest } from './sort-compare-request.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key-spec.js';
import type { SortOrderServices } from './sort-order-services.js';
import type { SortRowsFunction } from './sort-rows-function.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Reads sort records and orders or checks them. */
export class SortOrder {
  private readonly comparator: Ro<SortComparator>;

  private readonly keyParser: Ro<ParseSortKey>;

  private readonly results: Ro<BufferResultFactory>;

  private readonly values: Ro<CompareSortValues>;

  private readonly zero: number = ZERO;

  public constructor(services: Ro<SortOrderServices>) {
    this.comparator = services.comparator;
    this.keyParser = services.keyParser;
    this.results = services.results;
    this.values = services.values;
  }

  private static reverseFor(spec: Ro<SortKeySpec>, input: Ro<SortInput>): boolean {
    if (spec.modifiers.has('r')) {
      return !(input.reverse ?? false);
    }
    return input.reverse ?? false;
  }

  /** Checks sortedness and reports disorder or success. */
  public checkRows(
    rows: Ro<string[]>,
    input: Ro<SortInput>,
    keys: Ro<SortKeySpec[]> | undefined,
  ): ToolResult {
    for (let index: number = ONE; index < rows.length; index += ONE) {
      if (this.compare(
        String(rows[index - ONE]),
        String(rows[index]),
        input,
        keys,
      ) > this.zero) {
        const line: number = index + ONE;
        const message: string = input.checkQuiet ?? false ? '' : `sort: disorder at line ${String(line)}\n`;
        return this.results.text(message, {
          checked: false,
          line,
        }, ONE);
      }
    }
    return this.results.text('', { checked: true });
  }

  /** Parses requested sort keys when supplied. */
  public parseKeys(input: Ro<SortInput>): SortKeySpec[] | undefined {
    if (typeof input.keys === 'undefined') {
      return NO_VALUE;
    }
    return input.keys.map((value: string): SortKeySpec => this.keyParser.parse(value));
  }

  /** Reads separator-delimited records from an input stream. */
  public async readRecords(
    stream: Ro<AsyncIterable<Buffer>>,
    separator: string,
  ): Promise<string[]> {
    const rows: string[] = [];
    let buffer: string = '';
    for await (const chunk of stream) {
      const parts: string[] = (buffer + chunk.toString('utf8')).split(separator);
      buffer = String(parts.pop());
      rows.push(...parts);
    }
    if (buffer.length > this.zero) {
      rows.push(buffer);
    }
    return rows;
  }

  /** Sorts records stably with optional deduplication. */
  public readonly sortedRows: SortRowsFunction<string[]> = (
    rows,
    input,
    keys,
  ): string[] => {
    const ordered: string[] = [...rows].sort(
      (left: string, right: string): number => this.compare(
        left,
        right,
        input,
        keys,
      ),
    );
    return input.unique ?? false ? [...new Set(ordered)] : ordered;
  };

  private compare(
    left: string,
    right: string,
    input: Ro<SortInput>,
    keys: Ro<SortKeySpec[]> | undefined,
  ): number {
    const hasKeys: boolean = typeof keys !== 'undefined' && keys.length > this.zero;
    const request: SortCompareRequest = {
      input,
      keys,
      left,
      right,
    };
    const primary: number = this.comparePrimary(request);
    if (primary !== this.zero) {
      return hasKeys ? primary : this.comparator.applyReverse(primary, input);
    }
    return this.comparator.compareWholeLine(
      left,
      right,
      input,
    );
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
      if (value !== this.zero) {
        return value;
      }
    }
    return this.zero;
  }

  private comparePrimary(request: Ro<SortCompareRequest>): number {
    const {
      input,
      keys,
      left,
      right,
    } = request;
    if (typeof keys !== 'undefined' && keys.length > this.zero) {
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
    if (value === this.zero) {
      return this.zero;
    }
    return SortOrder.reverseFor(spec, input) ? -value : value;
  }
}
