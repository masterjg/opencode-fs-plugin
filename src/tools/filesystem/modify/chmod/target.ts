import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * One chmod target with its directory classification.
 */
export interface Target {
  readonly directory: boolean;
  readonly target: ResolvedTarget;
}
