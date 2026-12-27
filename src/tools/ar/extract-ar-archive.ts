import type { ArArchiveExtracting } from './ar-archive-extracting.js';
import { ArchiveExtractionRootResolver } from '@/tools/shared/archive/extraction-root.js';
import type { ArchiveFileWriting } from '@/tools/shared/archive/archive-file-writing.js';
import type { ArchiveTargetPlanning } from '@/tools/shared/archive/archive-target-planning.js';
import type { ArMember } from './ar-member.js';
import type { ExtractionRootResolving } from '@/tools/shared/archive/extraction-root-resolving.js';
import type { MemberNameNormalizing } from '@/tools/shared/archive/member-name-normalizing.js';
import { ModeApplyingArchiveFileWriter } from '@/tools/shared/archive/write-archive-file.js';
import { PlannedExtractionRunner } from '@/tools/shared/archive/run-archive-extraction.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberNameNormalizer } from '@/tools/shared/archive/safe-member-name.js';
import { SafeArchiveTargetPlanner } from '@/tools/shared/archive/plan-archive-target.js';

interface PlannedArMember {
  readonly kind: 'file';
  readonly member: ArMember;
  readonly target: ResolvedTarget;
}

/** Extracts ar members as regular files through planned permission checks. */
export class ArArchiveExtractor implements ArArchiveExtracting {
  private readonly files: Ro<ArchiveFileWriting> = new ModeApplyingArchiveFileWriter();

  private readonly names: Ro<MemberNameNormalizing> = new SafeArchiveMemberNameNormalizer();

  private readonly planner: Ro<ArchiveTargetPlanning> = new SafeArchiveTargetPlanner();

  private readonly roots: Ro<ExtractionRootResolving> = new ArchiveExtractionRootResolver();

  public async extract(
    ctx: Ro<RunContext>,
    members: Ro<readonly ArMember[]>,
    directory?: string,
  ): Promise<void> {
    const root: ResolvedTarget = await this.roots.resolve(ctx, directory);
    const extraction: PlannedExtractionRunner = new PlannedExtractionRunner();
    await extraction.run(ctx, {
      nameOf: (item: Ro<PlannedArMember>): string => item.member.name,
      plan: async (member: Ro<ArMember>): Promise<PlannedArMember> => await this.planMember(
        ctx,
        root,
        member,
      ),
      root,
      sources: members,
      write: async (item: Ro<PlannedArMember>): Promise<void> => await this.writeMember(
        ctx,
        item,
      ),
    });
  }

  private async planMember(
    ctx: Ro<RunContext>,
    root: ResolvedTarget,
    member: Ro<ArMember>,
  ): Promise<PlannedArMember> {
    return {
      kind: 'file',
      member,
      target: await this.planner.plan(
        ctx,
        root.full,
        this.names.normalize(member.name),
        'file',
      ),
    };
  }

  private async writeMember(ctx: Ro<RunContext>, item: Ro<PlannedArMember>): Promise<void> {
    await this.files.write(
      ctx,
      item.target.full,
      item.member.data,
      item.member.mode,
    );
  }
}
