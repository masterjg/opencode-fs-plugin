import type { ArchiveInlineMember } from '@/core/archive/inline/member.js';
import { InlineArchiveMemberReader } from '@/core/archive/inline/archive-member-reader.js';
import type { IO } from '@/core/contracts/io.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

import type { Ro } from '@/core/support/readonly/ro.js';

import type { RunContext } from '@/core/contracts/run-context.js';
import { SIX } from '@/core/support/numbers/digits/six.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/members/slash-path-separator-normalizer.js';
import type { ToolResult } from '@/core/contracts/tool/result.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';
import { ZipArchiveCompleter } from './archive-completer.js';
import type { ZipCreationInput } from '@/core/archive/zip/writing/creation-input.js';

import { ZipFile } from 'yazl';

import type { ZipWriter } from './writer.js';

const OCTAL_644 = 0o644;

/** Creates ZIP archives from inline text or stdin bytes. */
export class ZipStreamArchiveCreator {
  private readonly completer: ZipArchiveCompleter = new ZipArchiveCompleter();

  private readonly defaultLevel: number = SIX;

  private readonly defaultMode: number = OCTAL_644;

  private readonly members: InlineArchiveMemberReader = new InlineArchiveMemberReader();

  private readonly namer: SlashPathSeparatorNormalizer = new SlashPathSeparatorNormalizer();

  private readonly zero: number = ZERO;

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
  }
}
