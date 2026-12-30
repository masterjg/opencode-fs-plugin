import type { Ro } from '@/core/readonly/ro.js';
import type { Input as TailInput } from '@/tools/text/read/tail/input.js';

/**
 * Resolved tail count and options used to select or follow output.
 */
export interface Range {
  readonly count: number;
  readonly input: Ro<TailInput>;
}
