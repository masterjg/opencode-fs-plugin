import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Stats } from 'node:fs';

/**
 * One resolved rm removal target with metadata.
 */
export interface Target {
  readonly requested: string;
  readonly stats: Stats;
  readonly target: ResolvedTarget;
}
