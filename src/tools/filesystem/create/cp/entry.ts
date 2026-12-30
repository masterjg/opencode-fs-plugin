import type { Source as CpSource } from '@/tools/filesystem/create/cp/source.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * One planned copy source and destination pair.
 */
export interface Entry {
  readonly destination: ResolvedTarget;
  readonly source: CpSource;
}
