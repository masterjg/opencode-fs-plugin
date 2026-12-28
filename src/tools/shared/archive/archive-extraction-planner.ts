import type { ArchiveExtractionPlanning } from './archive-extraction-planning.js';
import type { ArchiveExtractionRequest } from './archive-extraction-request.js';
import { ArchiveExtractionRootResolver } from './extraction-root.js';
import type { ArchiveExtractionRunning } from './archive-extraction-running.js';
import type { ArchivePlan } from './archive-plan.js';
import type { ArchiveTargetPlanning } from './archive-target-planning.js';
import type { ExtractionRootResolving } from './extraction-root-resolving.js';
import type { MemberNameNormalizing } from './member-name-normalizing.js';
import { PlannedExtractionRunner } from './run-archive-extraction.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberNameNormalizer } from './safe-member-name.js';
import { SafeArchiveTargetPlanner } from './plan-archive-target.js';

/** Extraction planning and execution collaborators with safe names and targets. */
export class ArchiveExtractionPlanner implements ArchiveExtractionPlanning {
  public readonly extraction: Ro<ArchiveExtractionRunning> = new PlannedExtractionRunner();

  public readonly names: Ro<MemberNameNormalizing> = new SafeArchiveMemberNameNormalizer();

  public readonly planner: Ro<ArchiveTargetPlanning> = new SafeArchiveTargetPlanner();

  public readonly roots: Ro<ExtractionRootResolving> = new ArchiveExtractionRootResolver();

  public async extract<TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    request: Ro<ArchiveExtractionRequest<TSource, TPlan>>,
  ): Promise<string[]> {
    const root: ResolvedTarget = await this.roots.resolve(ctx, request.directory);
    return await this.extraction.run(ctx, request.run(root));
  }
}
