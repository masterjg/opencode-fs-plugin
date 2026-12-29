
import type { Request as ArchiveExtractionRequest } from '@/core/archive/extraction/request.js';

import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { MemberExtracting as ArchiveMemberExtracting } from '../../../core/archive/members/member-extracting.js';
import type { Run as ExtractionRun } from '@/core/archive/extraction/run.js';
import {
  ApplyingArchiveFileWriter as ModeApplyingArchiveFileWriter,
} from '@/core/archive/mode/applying-archive-file-writer.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveExtractionPipeline as SafeArchiveExtractionPipeline,
} from '@/core/archive/safe/archive-extraction-pipeline.js';

interface PlannedArMember {
  readonly kind: 'file';
  readonly member: ArchiveMember;
  readonly target: ResolvedTarget;
}

/** Extracts ar members as regular files through planned permission checks. */
export class ArchiveExtractor implements ArchiveMemberExtracting {
  private readonly files: ModeApplyingArchiveFileWriter = new ModeApplyingArchiveFileWriter();

  private readonly planning: SafeArchiveExtractionPipeline = new SafeArchiveExtractionPipeline();

  public readonly extract: ArchiveMemberExtracting['extract'] = async (
    ctx,
    members,
    directory,
  ): Promise<void> => {
    const request: ArchiveExtractionRequest<ArchiveMember, PlannedArMember> = {
      directory,
      run: (root: ResolvedTarget): ExtractionRun<ArchiveMember, PlannedArMember> => ({
        nameOf: (item: Ro<PlannedArMember>): string => item.member.name,
        plan: async (member: Ro<ArchiveMember>): Promise<PlannedArMember> => await this.planMember(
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
    member: Ro<ArchiveMember>,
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
