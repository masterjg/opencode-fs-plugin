import type { Ro } from '@/core/support/readonly/ro.js';
import type { TailInput } from './tail-input.js';

/** Resolved tail count and options used to select or follow output. */
export interface TailRange {
  readonly count: number;
  readonly input: Ro<TailInput>;
}
