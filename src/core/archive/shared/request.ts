import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Stats } from 'node:fs';

/**
 * One resolved archive source request with filesystem stats.
 */
export interface Request {
  readonly stats: Stats;
  readonly target: ResolvedTarget;
}
