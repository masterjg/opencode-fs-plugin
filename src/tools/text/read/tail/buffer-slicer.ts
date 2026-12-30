import type { Buf } from '@/core/readonly/buf.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Range as TailRange } from '@/tools/text/read/tail/range.js';

const NEWLINE = '\n';

/**
 * Slices trailing tail bytes or lines from a decoded buffer.
 */
export class BufferSlicer {
  private readonly newline: string = NEWLINE;

  /**
   * Handles the slice operation.
   *
   * @param data The data input.
   * @param view The view input.
   * @returns The resulting value.
   */
  public slice(data: Buf, view: Ro<TailRange>): Buffer {
    const { count, input } = view;
    if (typeof input.bytes !== 'undefined') {
      return data.subarray(Math.max(SequenceIndexes.first, data.length - count));
    }
    const text: string = data.toString('utf8');
    const trailing: boolean = text.endsWith(this.newline);
    const parts: string[] = text.split(this.newline);
    if (trailing) {
      parts.pop();
    }
    const selected: string[] = input.fromStart ?? false
      ? parts.slice(count - SequenceIndexes.next)
      : parts.slice(Math.max(SequenceIndexes.first, parts.length - count));
    const suffix: string = trailing ? this.newline : '';
    return Buffer.from(`${selected.join(this.newline)}${suffix}`, 'utf8');
  }
}
