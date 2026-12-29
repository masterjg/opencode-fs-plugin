import type { ArchivePlan } from './plan.js';
import type { ExtractionRun } from './run.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/** Optional destination and root-relative run builder for archive extraction. */
export interface ArchiveExtractionRequest<TSource, TPlan extends ArchivePlan> {
  readonly directory: string | undefined;
  readonly run: (root: ResolvedTarget) => ExtractionRun<TSource, TPlan>;
}
