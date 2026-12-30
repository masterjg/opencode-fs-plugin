
import type { Request as ArchiveExtractionRequest } from '@/core/archive/extraction/request.js';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { MemberExtracting as ArchiveMemberExtracting } from '@/core/archive/members/member-extracting.js';
import type { Run as ExtractionRun } from '@/core/archive/extraction/run.js';
import {
  ApplyingArchiveFileWriter as ModeApplyingArchiveFileWriter,
} from '@/core/archive/mode/applying-archive-file-writer.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveExtractionPipeline as SafeArchiveExtractionPipeline,
} from '@/core/archive/safe/archive-extraction-pipeline.js';

interface PlannedArMember {
  readonly kind: 'file';
  readonly member: ArchiveMember;
  readonly target: ResolvedTarget;
}

/**
 * Extracts ar members as regular files through planned permission checks.
 */
export class ArchiveExtractor implements ArchiveMemberExtracting {
  private readonly files: ModeApplyingArchiveFileWriter = new ModeApplyingArchiveFileWriter();

  private readonly planning: SafeArchiveExtractionPipeline = new SafeArchiveExtractionPipeline();

  /**
   * Handles the extract operation.
   *
   * @param ctx The ctx input.
   * @param members The members input.
   * @param directory The directory input.
   */
  public readonly extract: ArchiveMemberExtracting['extract'] = async (
    ctx,
    members,
    directory,
  ): Promise<void> => {
    const request: ArchiveExtractionRequest<ArchiveMember, PlannedArMember> = {
      directory,

      /**
       * Runs the configured value.
       *
       * @param root The root input.
       * @returns The resulting value.
       */
      run: (root: ResolvedTarget): ExtractionRun<ArchiveMember, PlannedArMember> => ({
        /**
         * Handles the name of operation.
         *
         * @param item The item input.
         * @returns The resulting value.
         */
        nameOf: (item: Ro<PlannedArMember>): string => item.member.name,

        /**
         * Handles the plan operation.
         *
         * @param member The member input.
         * @returns The resulting value.
         */
        plan: async (member: Ro<ArchiveMember>): Promise<PlannedArMember> => await this.planMember(
          ctx,
          root,
          member,
        ),
        root,
        sources: members,

        /**
         * Writes the configured value.
         *
         * @param item The item input.
         */
        write: async (item: Ro<PlannedArMember>): Promise<void> => await this.writeMember(
          ctx,
          item,
        ),
      }),
    };
    await this.planning.extract(ctx, request);
  };

  /**
   * Handles the plan member operation.
   *
   * @param ctx The ctx input.
   * @param root The root input.
   * @param member The member input.
   * @returns The resulting value.
   */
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

  /**
   * Writes the member.
   *
   * @param ctx The ctx input.
   * @param item The item input.
   */
  private async writeMember(ctx: Ro<RunContext>, item: Ro<PlannedArMember>): Promise<void> {
    await this.files.write(
      ctx,
      item.target.full,
      item.member.data,
      item.member.mode,
    );
  }
}
