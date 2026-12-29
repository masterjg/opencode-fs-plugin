import type { Counts as WcCounts } from './counts.js';

/** One wc row pairing counts with its display name. */
export interface NamedCounts {
  readonly counts: WcCounts;
  readonly name: string;
}
