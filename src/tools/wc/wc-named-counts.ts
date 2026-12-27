import type { WcCounts } from './wc-counts.js';

/** One wc row pairing counts with its display name. */
export interface WcNamedCounts {
  readonly counts: WcCounts;
  readonly name: string;
}
