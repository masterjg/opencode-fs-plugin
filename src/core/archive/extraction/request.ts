import type { Plan as ArchivePlan } from './plan.js';
import type { Run as ExtractionRun } from './run.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/** Optional destination and root-relative run builder for archive extraction. */
export interface Request<TSource, TPlan extends ArchivePlan> {
  readonly directory: string | undefined;
  readonly run: (root: ResolvedTarget) => ExtractionRun<TSource, TPlan>;
}
