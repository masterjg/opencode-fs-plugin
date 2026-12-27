import type { Buf } from '@/core/support/readonly/buf.js';
import type { WcCounts } from './wc-counts.js';

/** Computes wc counts for one input buffer. */
export interface WcCountComputer {
  readonly count: (data: Buf) => WcCounts;
}
