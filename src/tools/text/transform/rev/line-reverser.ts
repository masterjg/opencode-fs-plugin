
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import type { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';

/** Reverses Unicode code points of each line and restores its newline. */
export class LineReverser {
  private readonly text: Ro<UnicodeTextUtilities>;

  public constructor(text: Ro<UnicodeTextUtilities>) {
    this.text = text;
  }

  public reverse(line: Ro<TextLine>): string {
    const reversed: string = this.text.codePoints(line.text).reverse()
      .join('');
    const newline: string = line.newline ? '\n' : '';
    return `${reversed}${newline}`;
  }
}
