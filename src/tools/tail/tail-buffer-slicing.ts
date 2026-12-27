import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TailRange } from './tail-range.js';

/** Slices the trailing bytes or lines from a buffer for a tail range. */
export interface TailBufferSlicing {
  readonly slice: (data: Buf, view: Ro<TailRange>) => Buffer;
}
