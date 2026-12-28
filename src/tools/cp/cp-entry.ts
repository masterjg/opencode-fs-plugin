import type { CpSource } from './cp-source.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';

/** One planned copy source and destination pair. */
export interface CpEntry {
  readonly destination: ResolvedTarget;
  readonly source: CpSource;
}
