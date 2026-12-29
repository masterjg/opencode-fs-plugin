import type { Buf } from '@/core/support/readonly/buf.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { Values } from '@/core/support/numbers/values.js';

const HEX_20 = 0x20;
const HEX_7E = 0x7e;
const DOT = '.';

/** Formats binary rows into od offset, hex, and ASCII columns. */
export class FormatOdDump {
  private readonly dot: string = DOT;

  private readonly eight: number = Digits.eight;

  private readonly four: number = Digits.four;

  private readonly one: number = Digits.one;

  private readonly printableHigh: number = HEX_7E;

  private readonly printableLow: number = HEX_20;

  private readonly sixteen: number = Values.sixteen;

  private readonly three: number = Digits.three;

  private readonly two: number = Digits.two;

  private readonly zero: number = Digits.zero;

  /** Formats a byte slice into dump output lines. */
  public format(slice: Buf, offset: number, width: number): string[] {
    const lines: string[] = [];
    for (let position: number = this.zero; position < slice.length; position += width) {
      const row: Buffer = slice.subarray(position, position + width);
      const padWidth: number = width * this.three;
      const hex: string = this.hexGroups(row).padEnd(padWidth - this.one, ' ');
      lines.push(
        `${(offset + position).toString(this.sixteen).padStart(this.eight, '0')}: `
        + `${hex}  ${this.asciiColumn(row)}`,
      );
    }
    return lines;
  }

  private asciiColumn(row: Buf): string {
    const characters: string[] = [];
    for (const byte of row) {
      const printable: boolean = byte >= this.printableLow && byte <= this.printableHigh;
      characters.push(printable ? String.fromCharCode(byte) : this.dot);
    }
    return characters.join('');
  }

  private hexGroups(row: Buf): string {
    const groups: string[] = [];
    for (let index: number = this.zero; index < row.length; index += this.two) {
      groups.push(
        row
          .subarray(index, index + this.two)
          .toString('hex')
          .padEnd(this.four, ' '),
      );
    }
    return groups.join(' ');
  }
}
