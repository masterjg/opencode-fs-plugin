import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Stats } from 'node:fs';

/** One resolved archive source request with filesystem stats. */
export interface ArchiveRequest {
  readonly stats: Stats;
  readonly target: ResolvedTarget;
}
