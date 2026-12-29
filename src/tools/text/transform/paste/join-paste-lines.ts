import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

/** Joins input tables line by line or serially with a delimiter cycle. */
export class JoinPasteLines {
  private readonly previousFieldOffset: number = SequenceIndexes.previous;

  private static delimiterAt(delimiters: string, index: number): string {
    return delimiters.charAt(index % delimiters.length);
  }

  /** Builds paste rows from tables, delimiter cycle, and serial mode. */
  public buildRows(
    tables: Ro<string[][]>,
    delimiters: string,
    serial: boolean,
  ): string[] {
    if (serial) {
      return tables
        .filter((table: Ro<string[]>): boolean => table.length > CollectionSizes.empty)
        .map((table: Ro<string[]>): string => this.joinRow(table, delimiters));
    }
    const height: number = Math.max(
      CollectionSizes.empty,
      ...tables.map((table: Ro<string[]>): number => table.length),
    );
    const rows: string[] = [];
    for (let index: number = SequenceIndexes.first; index < height; index += SequenceIndexes.next) {
      const cells: string[] = tables.map(
        (table: Ro<string[]>): string => table[index] ?? '',
      );
      rows.push(this.joinRow(cells, delimiters));
    }
    return rows;
  }

  private joinRow(fields: Ro<string[]>, delimiters: string): string {
    const last: number = fields.length + this.previousFieldOffset;
    return fields
      .map((field: string, column: number): string => {
        const separator: string = column === last ? '' : JoinPasteLines.delimiterAt(delimiters, column);
        return `${field}${separator}`;
      })
      .join('');
  }
}
