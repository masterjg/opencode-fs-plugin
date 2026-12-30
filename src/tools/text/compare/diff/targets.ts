import type { BigIntStats, Stats } from 'node:fs';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * Resolved diff operands and their metadata.
 */
export interface Targets {
  readonly left: ResolvedTarget;
  readonly leftStats: Stats | BigIntStats;
  readonly right: ResolvedTarget;
  readonly rightStats: Stats | BigIntStats;
}
