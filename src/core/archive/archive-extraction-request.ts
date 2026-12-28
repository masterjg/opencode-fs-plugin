import type { ArchivePlan } from './archive-plan.js';
import type { ExtractionRun } from './extraction-run.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';

/** Optional destination and root-relative run builder for archive extraction. */
export interface ArchiveExtractionRequest<TSource, TPlan extends ArchivePlan> {
  readonly directory: string | undefined;
  readonly run: (root: ResolvedTarget) => ExtractionRun<TSource, TPlan>;
}
