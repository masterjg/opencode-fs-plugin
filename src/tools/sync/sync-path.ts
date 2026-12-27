import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';

/** Resolved sync target with its original request spelling. */
export interface SyncPath {
  readonly full: string;
  readonly requested: string;
  readonly target: ResolvedTarget;
}
