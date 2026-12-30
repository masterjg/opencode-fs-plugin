import { EntryDefaults } from '@/core/archive/zip/entry-defaults.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SourceArchivePermissionChecker } from '@/core/archive/checks/source-archive-permission-checker.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { ArchiveCompleter as ZipArchiveCompleter } from '@/core/archive/zip/writing/archive-completer.js';
import type { CreationInput as ZipCreationInput } from '@/core/archive/zip/writing/creation-input.js';
import { ZipFile } from 'yazl';
import { MemberAppender as ZipMemberAppender } from '@/core/archive/zip/writing/member-appender.js';
import type { Writer as ZipWriter } from '@/core/archive/zip/writing/writer.js';

/**
 * Creates ZIP archives from collected filesystem members with permission checks.
 */
export class PathArchiveCreator {
  private readonly appender: ZipMemberAppender = new ZipMemberAppender();

  private readonly completer: ZipArchiveCompleter = new ZipArchiveCompleter();

  private readonly defaultCompressionLevel: number = EntryDefaults.compressionLevel;

  private readonly permissions: SourceArchivePermissionChecker = new SourceArchivePermissionChecker();

  /**
   * Creates the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param members The members input.
   * @param archive The archive input.
   * @returns The resulting value.
   */
  public readonly create: (
    ctx: Ro<RunContext>,
    input: Ro<ZipCreationInput>,
    members: Ro<readonly SourceMember[]>,
    archive: Ro<ResolvedTarget>,
  ) => Promise<ToolResult> = async (
    ctx,
    input,
    members,
    archive,
  ): Promise<ToolResult> => {
    await this.permissions.check(
      ctx,
      members,
      archive,
    );
    const writer: ZipWriter = new ZipFile();
    await this.appender.add(
      ctx,
      writer,
      members,
      input.level ?? this.defaultCompressionLevel,
    );
    return await this.completer.complete(
      ctx,
      writer,
      archive,
      input,
      members.length,
    );
  };
}
