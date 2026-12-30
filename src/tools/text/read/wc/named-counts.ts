import type { Counts as WcCounts } from '@/tools/text/read/wc/counts.js';

/**
 * One wc row pairing counts with its display name.
 */
export interface NamedCounts {
  readonly counts: WcCounts;
  readonly name: string;
}
