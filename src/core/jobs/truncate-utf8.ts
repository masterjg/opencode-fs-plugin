import { ONE } from '../support/numbers/one.js';
import type { Utf8Truncator } from './utf8-truncator.js';
import { ZERO } from '../support/numbers/zero.js';

const HEX_80 = 0x80;
const HEX_C0 = 0xc0;

/** Truncates UTF-8 text at a byte limit without splitting a code point. */
export class ByteSafeUtf8Truncator implements Utf8Truncator {
  private readonly continuationEnd: number = HEX_C0;

  private readonly continuationStart: number = HEX_80;

  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  public truncate(text: string, maxBytes: number): string {
    const bytes: Buffer = Buffer.from(text, 'utf8');
    let end: number = Math.min(bytes.length, maxBytes);
    while (end > this.zero) {
      const byte: number = Number(bytes[end]);
      if (byte < this.continuationStart || byte >= this.continuationEnd) {
        break;
      }
      end -= this.one;
    }
    return bytes.subarray(this.zero, end).toString('utf8');
  }
}
