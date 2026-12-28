import type { ArchiveExtractionRequest } from './archive-extraction-request.js';
import type { ArchiveExtractionRunning } from './archive-extraction-running.js';
import type { ArchiveMemberNameNormalizing } from './archive-member-name-normalizing.js';
import type { ArchivePlan } from './archive-plan.js';
import type { ArchiveTargetPlanning } from './archive-target-planning.js';
import type { ExtractionRootResolving } from './extraction-root-resolving.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Shared planning and execution collaborators for archive extraction pipelines. */
export interface ArchiveExtractionPipeline {
  readonly extract: <TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    request: Ro<ArchiveExtractionRequest<TSource, TPlan>>,
  ) => Promise<string[]>;
  readonly extraction: Ro<ArchiveExtractionRunning>;
  readonly names: Ro<ArchiveMemberNameNormalizing>;
  readonly planner: Ro<ArchiveTargetPlanning>;
  readonly roots: Ro<ExtractionRootResolving>;
}
