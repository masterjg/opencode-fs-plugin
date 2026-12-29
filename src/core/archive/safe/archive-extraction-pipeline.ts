
import type { Request as ArchiveExtractionRequest } from '../extraction/request.js';
import { RootResolver as ArchiveExtractionRootResolver } from '../extraction/root-resolver.js';

import type { Plan as ArchivePlan } from '../extraction/plan.js';

import { PlannedExtractionRunner } from '../extraction/planned-extraction-runner.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ArchiveMemberNameNormalizer as SafeArchiveMemberNameNormalizer } from './archive-member-name-normalizer.js';
import { ArchiveTargetPlanner as SafeArchiveTargetPlanner } from './archive-target-planner.js';

/** Extraction planning and execution collaborators with safe names and targets. */
export class ArchiveExtractionPipeline {
  public readonly extraction: PlannedExtractionRunner = new PlannedExtractionRunner();

  public readonly names: SafeArchiveMemberNameNormalizer = new SafeArchiveMemberNameNormalizer();

  public readonly planner: SafeArchiveTargetPlanner = new SafeArchiveTargetPlanner();

  public readonly roots: ArchiveExtractionRootResolver = new ArchiveExtractionRootResolver();

  public async extract<TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    request: Ro<ArchiveExtractionRequest<TSource, TPlan>>,
  ): Promise<string[]> {
    const root: ResolvedTarget = await this.roots.resolve(ctx, request.directory);
    return await this.extraction.run(ctx, request.run(root));
  }
}
