import type { Buf } from '@/core/support/readonly/buf.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import { FOUR } from '@/core/support/numbers/four.js';
import type { OdDumper } from './od-dumper.js';
import { ONE } from '@/core/support/numbers/one.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const HEX_20 = 0x20;
const HEX_7E = 0x7e;
const DOT = '.';

/** Formats binary rows into od offset, hex, and ASCII columns. */
export class FormatOdDump implements OdDumper {
  private readonly dot: string = DOT;

  private readonly eight: number = EIGHT;

  private readonly four: number = FOUR;

  private readonly one: number = ONE;

  private readonly printableHigh: number = HEX_7E;

  private readonly printableLow: number = HEX_20;

  private readonly sixteen: number = SIXTEEN;

  private readonly three: number = THREE;

  private readonly two: number = TWO;

  private readonly zero: number = ZERO;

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
