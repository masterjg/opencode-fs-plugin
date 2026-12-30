import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ParseSortKey } from '@/tools/text/transform/sort/parse-sort-key.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';
import type { OrderServices as SortOrderServices } from '@/tools/text/transform/sort/order-services.js';
import type { RowsFunction as SortRowsFunction } from '@/tools/text/transform/sort/rows-function.js';
import { ValueOrder as SortValueOrder } from '@/tools/text/transform/sort/value-order.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const EQUAL_ORDER = 0;

/**
 * Reads sort records and orders or checks them.
 */
export class Order {
  private readonly keyParser: Ro<ParseSortKey>;

  private readonly minimumBufferedLength: number = CollectionSizes.empty;

  private readonly orderer: SortValueOrder;

  private readonly results: Ro<BufferResultFactory>;

  /**
   * Creates the order instance.
   *
   * @param services The services input.
   */
  public constructor(services: Ro<SortOrderServices>) {
    this.keyParser = services.keyParser;
    this.orderer = new SortValueOrder(services.comparator, services.values);
    this.results = services.results;
  }

  /**
   * Checks sortedness and reports disorder or success.
   *
   * @param rows The rows input.
   * @param input The input argument.
   * @param keys The keys input.
   * @returns The resulting value.
   */
  public checkRows(
    rows: Ro<string[]>,
    input: Ro<SortInput>,
    keys: Ro<SortKeySpec[]> | undefined,
  ): ToolResult {
    for (let index: number = SequenceIndexes.next; index < rows.length; index += SequenceIndexes.next) {
      if (this.orderer.compare(
        String(rows[index + SequenceIndexes.previous]),
        String(rows[index]),
        input,
        keys,
      ) > EQUAL_ORDER) {
        const line: number = index + SequenceIndexes.next;
        const message: string = input.checkQuiet ?? false ? '' : `sort: disorder at line ${String(line)}\n`;
        return this.results.text(message, {
          checked: false,
          line,
        }, ExitCodes.failure);
      }
    }
    return this.results.text('', { checked: true });
  }

  /**
   * Parses requested sort keys when supplied.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public parseKeys(input: Ro<SortInput>): SortKeySpec[] | undefined {
    if (typeof input.keys === 'undefined') {
      return NO_VALUE;
    }
    return input.keys.map((value: string): SortKeySpec => this.keyParser.parse(value));
  }

  /**
   * Reads separator-delimited records from an input stream.
   *
   * @param stream The stream input.
   * @param separator The separator input.
   * @returns The resulting value.
   */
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
    if (buffer.length > this.minimumBufferedLength) {
      rows.push(buffer);
    }
    return rows;
  }

  /**
   * Sorts records stably with optional deduplication.
   *
   * @param rows The rows input.
   * @param input The input argument.
   * @param keys The keys input.
   * @returns The resulting value.
   */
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
