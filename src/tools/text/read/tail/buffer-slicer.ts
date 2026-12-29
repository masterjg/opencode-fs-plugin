import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import type { Range as TailRange } from './range.js';

const NEWLINE = '\n';

/** Slices trailing tail bytes or lines from a decoded buffer. */
export class BufferSlicer {
  private readonly newline: string = NEWLINE;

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
