import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Stats } from 'node:fs';

/**
 * Resolved path target paired with optional pre-existing stats.
 */
export interface PreparedPath {
  readonly stats: Stats | undefined;
  readonly target: ResolvedTarget;
}
