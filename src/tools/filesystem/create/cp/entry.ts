import type { CpSource } from './source.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/** One planned copy source and destination pair. */
export interface CpEntry {
  readonly destination: ResolvedTarget;
  readonly source: CpSource;
}
