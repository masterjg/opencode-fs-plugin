import type { ArchiveExtractionPipeline } from './archive-extraction-pipeline.js';
import type { ArchiveExtractionRequest } from './archive-extraction-request.js';
import { ArchiveExtractionRootResolver } from './archive-extraction-root-resolver.js';
import type { ArchiveExtractionRunning } from './archive-extraction-running.js';
import type { ArchiveMemberNameNormalizing } from './archive-member-name-normalizing.js';
import type { ArchivePlan } from './archive-plan.js';
import type { ArchiveTargetPlanning } from './archive-target-planning.js';
import type { ExtractionRootResolving } from './extraction-root-resolving.js';
import { PlannedExtractionRunner } from './planned-extraction-runner.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberNameNormalizer } from './safe-archive-member-name-normalizer.js';
import { SafeArchiveTargetPlanner } from './safe-archive-target-planner.js';

/** Extraction planning and execution collaborators with safe names and targets. */
export class SafeArchiveExtractionPipeline implements ArchiveExtractionPipeline {
  public readonly extraction: Ro<ArchiveExtractionRunning> = new PlannedExtractionRunner();

  public readonly names: Ro<ArchiveMemberNameNormalizing> = new SafeArchiveMemberNameNormalizer();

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
