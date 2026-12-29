
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const NEWLINE = '\n';

/** Wraps encoded base64 text at the requested line width. */
export class Base64LineWrapper {
  private readonly newline: string = NEWLINE;

  private readonly zero: number = ZERO;

  public wrap(encoded: string, width: number): string {
    if (width > this.zero) {
      const pattern = new RegExp(`.{1,${String(width)}}`, 'gu');
      return encoded.replace(pattern, `$&${this.newline}`);
    }
    return `${encoded}${this.newline}`;
  }
}
