import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Stats } from 'node:fs';

/**
 * One prepared find root passed to root matching.
 */
export interface RootMatchRequest {
  readonly requested: string;
  readonly rootStats: Stats;
  readonly target: ResolvedTarget;
}
