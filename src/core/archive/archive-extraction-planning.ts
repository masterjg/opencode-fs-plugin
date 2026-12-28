import type { ArchiveExtractionRequest } from './archive-extraction-request.js';
import type { ArchiveExtractionRunning } from './archive-extraction-running.js';
import type { ArchivePlan } from './archive-plan.js';
import type { ArchiveTargetPlanning } from './archive-target-planning.js';
import type { ExtractionRootResolving } from './extraction-root-resolving.js';
import type { MemberNameNormalizing } from './member-name-normalizing.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Shared planning and execution collaborators for archive extraction pipelines. */
export interface ArchiveExtractionPlanning {
  readonly extract: <TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    request: Ro<ArchiveExtractionRequest<TSource, TPlan>>,
  ) => Promise<string[]>;
  readonly extraction: Ro<ArchiveExtractionRunning>;
  readonly names: Ro<MemberNameNormalizing>;
  readonly planner: Ro<ArchiveTargetPlanning>;
  readonly roots: Ro<ExtractionRootResolving>;
}
