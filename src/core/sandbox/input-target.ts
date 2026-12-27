import type { ResolvedTarget } from './resolved-target.js';

/** Resolved read target preserving the caller's requested spelling. */
export interface InputTarget {
  readonly full: string;
  readonly requested: string;
  readonly target: ResolvedTarget;
}
