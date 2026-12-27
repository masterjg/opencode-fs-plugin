import type { Buf } from '@/core/support/readonly/buf.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TailBufferSlicing } from './tail-buffer-slicing.js';
import type { TailRange } from './tail-range.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NEWLINE = '\n';

/** Slices trailing tail bytes or lines from a decoded buffer. */
export class TailBufferSlicer implements TailBufferSlicing {
  private readonly newline: string = NEWLINE;

  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  public slice(data: Buf, view: Ro<TailRange>): Buffer {
    const { count, input } = view;
    if (typeof input.bytes !== 'undefined') {
      return data.subarray(Math.max(this.zero, data.length - count));
    }
    const text: string = data.toString('utf8');
    const trailing: boolean = text.endsWith(this.newline);
    const parts: string[] = text.split(this.newline);
    if (trailing) {
      parts.pop();
    }
    const selected: string[] = input.fromStart ?? false
      ? parts.slice(count - this.one)
      : parts.slice(Math.max(this.zero, parts.length - count));
    const suffix: string = trailing ? this.newline : '';
    return Buffer.from(`${selected.join(this.newline)}${suffix}`, 'utf8');
  }
}
