import type { Ro } from '@/core/support/readonly/ro.js';
import type { Input as TailInput } from './input.js';

/** Resolved tail count and options used to select or follow output. */
export interface Range {
  readonly count: number;
  readonly input: Ro<TailInput>;
}
