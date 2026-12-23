import { ONE, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { TailView } from './tail-follow.js';

/**
 * Selects the requested trailing lines or bytes.
 *
 * @param data - Input bytes.
 * @param view - Output settings.
 * @returns Selected bytes.
 */
export const tailBuffer = (data: DeepReadonly<Buffer>, view: DeepReadonly<TailView>): Buffer => {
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
  const slice: string[]
    = input.fromStart ?? false ? parts.slice(count - ONE) : parts.slice(Math.max(ZERO, parts.length - count));
  return Buffer.from(slice.join('\n') + (trailing ? '\n' : ''), 'utf8');
};
