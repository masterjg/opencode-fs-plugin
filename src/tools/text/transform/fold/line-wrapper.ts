import { CollectionSizes } from '@/core/collection-sizes.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const LEADING_SPACES = /^ +/u;

const SPACE = ' ';

/**
 * Wraps fold lines at a fixed width and optionally breaks at spaces.
 */
export class LineWrapper {
  private readonly leadingSpaces: RegExp = LEADING_SPACES;

  private readonly space: string = SPACE;

  /**
   * Handles the wrap operation.
   *
   * @param text The text input.
   * @param width The width input.
   * @param spaces The spaces input.
   * @returns The resulting value.
   */
  public wrap(text: string, width: number, spaces: boolean): string[] {
    if (text.length === CollectionSizes.empty) {
      return [''];
    }
    const chunks: string[] = [];
    let rest: string = text;
    while (rest.length > width) {
      let cut: number = width;
      if (spaces) {
        const space: number = rest.lastIndexOf(this.space, width);
        if (space > CollectionSizes.empty) {
          cut = space + SequenceIndexes.next;
        }
      }
      chunks.push(rest.slice(SequenceIndexes.first, cut));
      rest = rest.slice(cut);
      if (spaces) {
        rest = rest.replace(this.leadingSpaces, '');
      }
    }
    chunks.push(rest);
    return chunks;
  }
}
