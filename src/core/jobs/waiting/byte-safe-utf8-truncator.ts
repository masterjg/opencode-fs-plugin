import { SequenceIndexes } from '@/core/sequence-indexes.js';

const CONTINUATION_BYTE_MAX: number = 0xc0;

const CONTINUATION_BYTE_MIN: number = 0x80;

/**
 * Truncates UTF-8 text at a byte limit without splitting a code point.
 */
export class ByteSafeUtf8Truncator {
  private readonly continuationEnd: number = CONTINUATION_BYTE_MAX;

  private readonly continuationStart: number = CONTINUATION_BYTE_MIN;

  /**
   * Handles the truncate operation.
   *
   * @param text The text input.
   * @param maxBytes The max bytes input.
   * @returns The resulting value.
   */
  public truncate(text: string, maxBytes: number): string {
    const bytes: Buffer = Buffer.from(text, 'utf8');
    let end: number = Math.min(bytes.length, maxBytes);
    while (end > SequenceIndexes.first) {
      const byte: number = Number(bytes[end]);
      if (byte < this.continuationStart || byte >= this.continuationEnd) {
        break;
      }
      end -= SequenceIndexes.next;
    }
    return bytes.subarray(SequenceIndexes.first, end).toString('utf8');
  }
}
