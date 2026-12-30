import type { Member as ArchiveInlineMember } from '@/core/archive/inline/member.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { EntryDefaults } from '@/core/archive/zip/entry-defaults.js';
import { ArchiveMemberReader as InlineArchiveMemberReader } from '@/core/archive/inline/archive-member-reader.js';
import type { IO } from '@/core/contracts/io.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/members/slash-path-separator-normalizer.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { ArchiveCompleter as ZipArchiveCompleter } from '@/core/archive/zip/writing/archive-completer.js';
import type { CreationInput as ZipCreationInput } from '@/core/archive/zip/writing/creation-input.js';
import { ZipFile } from 'yazl';
import type { Writer as ZipWriter } from '@/core/archive/zip/writing/writer.js';

/**
 * Creates ZIP archives from inline text or stdin bytes.
 */
export class StreamArchiveCreator {
  private readonly completer: ZipArchiveCompleter = new ZipArchiveCompleter();

  private readonly defaultCompressionLevel: number = EntryDefaults.compressionLevel;

  private readonly members: InlineArchiveMemberReader = new InlineArchiveMemberReader();

  private readonly namer: SlashPathSeparatorNormalizer = new SlashPathSeparatorNormalizer();

  /**
   * Creates the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @param archive The archive input.
   * @returns The resulting value.
   */
  public async create(
    ctx: Ro<RunContext>,
    input: Ro<ZipCreationInput>,
    io: Ro<IO>,
    archive: Ro<ResolvedTarget>,
  ): Promise<ToolResult> {
    const member: ArchiveInlineMember = await this.members.read(ctx, {
      archive,
      input: input.input,
      io,
      member: input.member,
    });
    const writer: ZipWriter = new ZipFile();
    const level: number = input.level ?? this.defaultCompressionLevel;
    writer.addBuffer(member.data, this.namer.name(member.name), {
      compress: level !== EntryDefaults.compressionDisabled,
      compressionLevel: level,
      mode: EntryDefaults.fileMode,
      mtime: new Date(ctx.runtime.now()),
    });
    return await this.completer.complete(
      ctx,
      writer,
      archive,
      input,
      CollectionSizes.single,
    );
  }
}
