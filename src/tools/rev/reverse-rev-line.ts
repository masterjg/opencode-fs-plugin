import type { RevLineReversal } from './rev-line-reversal.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';

/** Reverses Unicode code points of each line and restores its newline. */
export class RevLineReverser implements RevLineReversal {
  private readonly text: Ro<TextUtilities>;

  public constructor(text: Ro<TextUtilities>) {
    this.text = text;
  }

  public reverse(line: Ro<TextLine>): string {
    const reversed: string = this.text.codePoints(line.text).reverse()
      .join('');
    const newline: string = line.newline ? '\n' : '';
    return `${reversed}${newline}`;
  }
}
