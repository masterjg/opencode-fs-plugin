import type { ArchiveInlineMember } from '@/core/archive/archive-inline-member.js';
import type { ArchivePathSeparatorNormalizing } from '@/core/archive/archive-path-separator-normalizing.js';
import { InlineArchiveMemberReader } from '@/core/archive/inline-archive-member-reader.js';
import type { InlineMemberReading } from '@/core/archive/inline-member-reading.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIX } from '@/core/support/numbers/six.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/slash-path-separator-normalizer.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';
import { ZipArchiveCompleter } from './zip-archive-completer.js';
import type { ZipArchiveCompleting } from './zip-archive-completing.js';
import { ZipFile } from 'yazl';
import type { ZipStreamArchiveCreation } from './zip-stream-archive-creation.js';
import type { ZipWriter } from './zip-writer.js';

const OCTAL_644 = 0o644;

/** Creates ZIP archives from inline text or stdin bytes. */
export class ZipStreamArchiveCreator implements ZipStreamArchiveCreation {
  private readonly completer: Ro<ZipArchiveCompleting> = new ZipArchiveCompleter();

  private readonly defaultLevel: number = SIX;

  private readonly defaultMode: number = OCTAL_644;

  private readonly members: Ro<InlineMemberReading> = new InlineArchiveMemberReader();

  private readonly namer: Ro<ArchivePathSeparatorNormalizing> = new SlashPathSeparatorNormalizer();

  private readonly zero: number = ZERO;

  public readonly create: ZipStreamArchiveCreation['create'] = async (
    ctx,
    input,
    io,
    archive,
  ): Promise<ToolResult> => {
    const member: ArchiveInlineMember = await this.members.read(ctx, {
      archive,
      input: input.input,
      io,
      member: input.member,
    });
    const writer: ZipWriter = new ZipFile();
    const level: number = input.level ?? this.defaultLevel;
    writer.addBuffer(member.data, this.namer.name(member.name), {
      compress: level !== this.zero,
      compressionLevel: level,
      mode: this.defaultMode,
      mtime: new Date(ctx.runtime.now()),
    });
    return await this.completer.complete(
      ctx,
      writer,
      archive,
      input,
      ONE,
    );
  };
}
