import type { ArchivePlan } from './archive-plan.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';

/** Describes one planned archive extraction pipeline. */
export interface ExtractionRun<TSource, TPlan extends ArchivePlan> {
  readonly modeOf?: ((item: TPlan) => number) | undefined;
  readonly nameOf: (item: TPlan) => string;
  readonly plan: (source: TSource) => Promise<TPlan>;
  readonly prepare?: (() => Promise<void>) | undefined;
  readonly root: ResolvedTarget;
  readonly sources: readonly TSource[];
  readonly write: (item: TPlan) => Promise<void>;
}
