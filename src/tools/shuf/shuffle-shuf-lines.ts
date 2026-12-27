import * as crypto from 'node:crypto';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ShufDelimiter } from './shuf-delimiter.js';
import type { ShufShuffling } from './shuf-shuffling.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NEGATIVE_ONE = -ONE;

/** Splits shuf records and shuffles them using random swaps. */
export class ShuffleShufLines implements ShufShuffling {
  private readonly negativeOne: number = NEGATIVE_ONE;

  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  /** Splits and shuffles records, optionally limiting the result count. */
  public shuffle(
    text: string,
    delimiter: ShufDelimiter,
    headCount?: number,
  ): string[] {
    const rows: string[] = text.split(delimiter);
    if (rows.length !== this.zero && rows.at(this.negativeOne) === '') {
      rows.pop();
    }
    const result: string[] = this.shuffleRows(rows.slice());
    return typeof headCount === 'undefined' ? result : result.slice(this.zero, headCount);
  }

  private shuffleRows(rows: Ro<string[]>): string[] {
    const shuffled: string[] = [...rows];
    for (let index: number = shuffled.length - this.one; index > this.zero; index -= this.one) {
      const swap: number = crypto.randomInt(index + this.one);
      const current: string = String(shuffled[index]);
      const other: string = String(shuffled[swap]);
      shuffled[index] = other;
      shuffled[swap] = current;
    }
    return shuffled;
  }
}
