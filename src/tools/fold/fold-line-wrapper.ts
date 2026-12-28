import type { FoldLineWrapping } from './fold-line-wrapping.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const LEADING_SPACES = /^ +/u;
const SPACE = ' ';

/** Wraps fold lines at a fixed width and optionally breaks at spaces. */
export class FoldLineWrapper implements FoldLineWrapping {
  private readonly leadingSpaces: RegExp = LEADING_SPACES;

  private readonly one: number = ONE;

  private readonly space: string = SPACE;

  private readonly zero: number = ZERO;

  public wrap(text: string, width: number, spaces: boolean): string[] {
    if (text.length === this.zero) {
      return [''];
    }
    const chunks: string[] = [];
    let rest: string = text;
    while (rest.length > width) {
      let cut: number = width;
      if (spaces) {
        const space: number = rest.lastIndexOf(this.space, width);
        if (space > this.zero) {
          cut = space + this.one;
        }
      }
      chunks.push(rest.slice(this.zero, cut));
      rest = rest.slice(cut);
      if (spaces) {
        rest = rest.replace(this.leadingSpaces, '');
      }
    }
    chunks.push(rest);
    return chunks;
  }
}
