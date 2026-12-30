import type { Buf } from '@/core/readonly/buf.js';
import { NumberRadices } from '@/core/number-radices.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const BYTES_PER_HEX_GROUP = 2;

const DOT = '.';

const PRINTABLE_ASCII_MINIMUM = 0x20;

const PRINTABLE_ASCII_MAXIMUM = 0x7e;

const HEX_COLUMN_TRAILING_TRIM = 1;

const HEX_COLUMN_WIDTH_PER_BYTE = 3;

const HEX_GROUP_WIDTH = 4;

const OFFSET_WIDTH = 8;

/**
 * Formats binary rows into od offset, hex, and ASCII columns.
 */
export class FormatOdDump {
  private readonly bytesPerHexGroup: number = BYTES_PER_HEX_GROUP;

  private readonly dot: string = DOT;

  private readonly printableHigh: number = PRINTABLE_ASCII_MAXIMUM;

  private readonly printableLow: number = PRINTABLE_ASCII_MINIMUM;

  /**
   * Formats a byte slice into dump output lines.
   *
   * @param slice The slice input.
   * @param offset The offset input.
   * @param width The width input.
   * @returns The resulting value.
   */
  public format(slice: Buf, offset: number, width: number): string[] {
    const lines: string[] = [];
    for (let position: number = SequenceIndexes.first; position < slice.length; position += width) {
      const row: Buffer = slice.subarray(position, position + width);
      const padWidth: number = width * HEX_COLUMN_WIDTH_PER_BYTE;
      const hex: string = this.hexGroups(row).padEnd(padWidth - HEX_COLUMN_TRAILING_TRIM, ' ');
      lines.push(
        `${(offset + position).toString(NumberRadices.hexadecimal).padStart(OFFSET_WIDTH, '0')}: `
        + `${hex}  ${this.asciiColumn(row)}`,
      );
    }
    return lines;
  }

  /**
   * Handles the ascii column operation.
   *
   * @param row The row input.
   * @returns The resulting value.
   */
  private asciiColumn(row: Buf): string {
    const characters: string[] = [];
    for (const byte of row) {
      const printable: boolean = byte >= this.printableLow && byte <= this.printableHigh;
      characters.push(printable ? String.fromCharCode(byte) : this.dot);
    }
    return characters.join('');
  }

  /**
   * Handles the hex groups operation.
   *
   * @param row The row input.
   * @returns The resulting value.
   */
  private hexGroups(row: Buf): string {
    const groups: string[] = [];
    for (let index: number = SequenceIndexes.first; index < row.length; index += this.bytesPerHexGroup) {
      groups.push(
        row
          .subarray(index, index + this.bytesPerHexGroup)
          .toString('hex')
          .padEnd(HEX_GROUP_WIDTH, ' '),
      );
    }
    return groups.join(' ');
  }
}
