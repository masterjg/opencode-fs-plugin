import type { HeadInput } from './head-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Validates head range options and selects the requested bytes or lines. */
export interface HeadRangeSelection {
  readonly assertOptions: (input: Ro<HeadInput>) => void;
  readonly select: (
    stream: Ro<AsyncIterable<Buffer>>,
    input: Ro<HeadInput>,
  ) => Promise<Buffer>;
}
