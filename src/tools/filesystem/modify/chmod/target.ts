import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/** One chmod target with its directory classification. */
export interface ChmodTarget {
  readonly directory: boolean;
  readonly target: ResolvedTarget;
}
