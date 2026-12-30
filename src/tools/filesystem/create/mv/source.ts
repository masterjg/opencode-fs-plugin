import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Stats } from 'node:fs';

/**
 * Resolved mv source with its link referent metadata.
 */
export interface Source {
  readonly referent: { readonly dev: number; readonly ino: number } | undefined;
  readonly requested: string;
  readonly stats: Stats;
  readonly target: ResolvedTarget;
}
