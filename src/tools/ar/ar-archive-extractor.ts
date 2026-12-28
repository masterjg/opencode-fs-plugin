import type { ArArchiveExtracting } from './ar-archive-extracting.js';
import { ArchiveExtractionPlanner } from '@/tools/shared/archive/archive-extraction-planner.js';
import type { ArchiveExtractionPlanning } from '@/tools/shared/archive/archive-extraction-planning.js';
import type { ArchiveExtractionRequest } from '@/tools/shared/archive/archive-extraction-request.js';
import type { ArchiveFileWriting } from '@/tools/shared/archive/archive-file-writing.js';
import type { ArMember } from './ar-member.js';
import type { ExtractionRun } from '@/tools/shared/archive/extraction-run.js';
import { ModeApplyingArchiveFileWriter } from '@/tools/shared/archive/mode-applying-archive-file-writer.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

interface PlannedArMember {
  readonly kind: 'file';
  readonly member: ArMember;
  readonly target: ResolvedTarget;
}

/** Extracts ar members as regular files through planned permission checks. */
export class ArArchiveExtractor implements ArArchiveExtracting {
  private readonly files: Ro<ArchiveFileWriting> = new ModeApplyingArchiveFileWriter();

  private readonly planning: Ro<ArchiveExtractionPlanning> = new ArchiveExtractionPlanner();

  public readonly extract: ArArchiveExtracting['extract'] = async (
    ctx,
    members,
    directory,
  ): Promise<void> => {
    const request: ArchiveExtractionRequest<ArMember, PlannedArMember> = {
      directory,
      run: (root: ResolvedTarget): ExtractionRun<ArMember, PlannedArMember> => ({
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
      }),
    };
    await this.planning.extract(ctx, request);
  };

  private async planMember(
    ctx: Ro<RunContext>,
    root: ResolvedTarget,
    member: Ro<ArMember>,
  ): Promise<PlannedArMember> {
    return {
      kind: 'file',
      member,
      target: await this.planning.planner.plan(
        ctx,
        root.full,
        this.planning.names.normalize(member.name),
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
