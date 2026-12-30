import * as crypto from 'node:crypto';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Delimiter as ShufDelimiter } from '@/tools/text/transform/shuf/delimiter.js';

/**
 * Splits shuf records and shuffles them using random swaps.
 */
export class ShuffleShufLines {
  private readonly firstItemIndex: number = SequenceIndexes.first;

  /**
   * Splits and shuffles records, optionally limiting the result count.
   *
   * @param text The text input.
   * @param delimiter The delimiter input.
   * @param headCount The head count input.
   * @returns The resulting value.
   */
  public shuffle(
    text: string,
    delimiter: ShufDelimiter,
    headCount?: number,
  ): string[] {
    const rows: string[] = text.split(delimiter);
    if (rows.length !== CollectionSizes.empty && rows.at(SequenceIndexes.previous) === '') {
      rows.pop();
    }
    const result: string[] = this.shuffleRows(rows.slice());
    return typeof headCount === 'undefined' ? result : result.slice(SequenceIndexes.first, headCount);
  }

  /**
   * Handles the shuffle rows operation.
   *
   * @param rows The rows input.
   * @returns The resulting value.
   */
  private shuffleRows(rows: Ro<string[]>): string[] {
    const shuffled: string[] = [...rows];
    for (
      let index: number = shuffled.length + SequenceIndexes.previous;
      index > this.firstItemIndex;
      index += SequenceIndexes.previous
    ) {
      const swap: number = crypto.randomInt(index + SequenceIndexes.next);
      const current: string = String(shuffled[index]);
      const other: string = String(shuffled[swap]);
      shuffled[index] = other;
      shuffled[swap] = current;
    }
    return shuffled;
  }
}
