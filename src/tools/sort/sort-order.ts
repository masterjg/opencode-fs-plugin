import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ParseSortKey } from './parse-sort-key.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key-spec.js';
import type { SortOrderServices } from './sort-order-services.js';
import type { SortRowsFunction } from './sort-rows-function.js';
import { SortValueOrder } from './sort-value-order.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Reads sort records and orders or checks them. */
export class SortOrder {
  private readonly keyParser: Ro<ParseSortKey>;

  private readonly orderer: SortValueOrder;

  private readonly results: Ro<BufferResultFactory>;

  private readonly zero: number = ZERO;

  public constructor(services: Ro<SortOrderServices>) {
    this.keyParser = services.keyParser;
    this.orderer = new SortValueOrder(services.comparator, services.values);
    this.results = services.results;
  }

  /** Checks sortedness and reports disorder or success. */
  public checkRows(
    rows: Ro<string[]>,
    input: Ro<SortInput>,
    keys: Ro<SortKeySpec[]> | undefined,
  ): ToolResult {
    for (let index: number = ONE; index < rows.length; index += ONE) {
      if (this.orderer.compare(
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
  ): string[] => this.orderer.sortedRows(
    rows,
    input,
    keys,
  );
}
