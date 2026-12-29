import { Digits } from '@/core/support/numbers/digits.js';

const NEWLINE = '\n';

/** Wraps encoded base64 text at the requested line width. */
export class LineWrapper {
  private readonly newline: string = NEWLINE;

  private readonly zero: number = Digits.zero;

  public wrap(encoded: string, width: number): string {
    if (width > this.zero) {
      const pattern = new RegExp(`.{1,${String(width)}}`, 'gu');
      return encoded.replace(pattern, `$&${this.newline}`);
    }
    return `${encoded}${this.newline}`;
  }
}
