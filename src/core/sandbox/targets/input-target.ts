import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * Resolved read target preserving the caller's requested spelling.
 */
export interface InputTarget {
  readonly full: string;
  readonly requested: string;
  readonly target: ResolvedTarget;
}
