import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * Requested chown path paired with its resolved target.
 */
export interface OwnedTarget {
  readonly requested: string;
  readonly target: ResolvedTarget;
}
