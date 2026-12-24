import type { Buf, Ro } from '../core/readonly.js';
import { ONE, ZERO } from '../core/numbers.js';
import type { TailView } from './tail-follow.js';
export const tailBuffer = (data: Buf, view: Ro<TailView>): Buffer => {
  const { count, input } = view;
  if (typeof input.bytes !== 'undefined') {
    return data.subarray(Math.max(ZERO, data.length - count));
  }
  const text: string = data.toString('utf8');
  const trailing: boolean = text.endsWith('\n');
  const parts: string[] = text.split('\n');
  if (trailing) {
    parts.pop();
  }
  const slice: Extract<string[], unknown>
    = input.fromStart ?? false ? parts.slice(count - ONE) : parts.slice(Math.max(ZERO, parts.length - count));
  return Buffer.from(slice.join('\n') + (trailing ? '\n' : ''), 'utf8');
};
