import * as crypto from 'node:crypto';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Delimiter as ShufDelimiter } from './delimiter.js';

const NEGATIVE_ONE = -Digits.one;

/** Splits shuf records and shuffles them using random swaps. */
export class ShuffleShufLines {
  private readonly zero: number = Digits.zero;

  /** Splits and shuffles records, optionally limiting the result count. */
  public shuffle(
    text: string,
    delimiter: ShufDelimiter,
    headCount?: number,
  ): string[] {
    const rows: string[] = text.split(delimiter);
    if (rows.length !== this.zero && rows.at(NEGATIVE_ONE) === '') {
      rows.pop();
    }
    const result: string[] = this.shuffleRows(rows.slice());
    return typeof headCount === 'undefined' ? result : result.slice(this.zero, headCount);
  }

  private shuffleRows(rows: Ro<string[]>): string[] {
    const shuffled: string[] = [...rows];
    for (let index: number = shuffled.length - Digits.one; index > this.zero; index -= Digits.one) {
      const swap: number = crypto.randomInt(index + Digits.one);
      const current: string = String(shuffled[index]);
      const other: string = String(shuffled[swap]);
      shuffled[index] = other;
      shuffled[swap] = current;
    }
    return shuffled;
  }
}
