import type { Ro } from '@/core/support/readonly/ro.js';
import type { TailInput } from './tail-input.js';
import type { TailRange } from './tail-range.js';

/** Validates tail options, decides headers, and resolves the output range. */
export interface TailRangeSelecting {
  readonly assertOptions: (input: Ro<TailInput>) => void;
  readonly needsHeader: (count: number, input: Ro<TailInput>) => boolean;
  readonly rangeFor: (input: Ro<TailInput>) => TailRange;
}
