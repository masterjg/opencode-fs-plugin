
import { ArArchiveExtractor } from './archive-extractor.js';
import { ArArchiveWriter } from './archive-writer.js';
import type { ArchiveMember } from '@/core/archive/members/member.js';
import type { ArchiveMemberExtracting } from '../../../core/archive/members/member-extracting.js';
import { ArchiveModeHandler } from '@/core/archive/mode/handler.js';
import type { ArInput } from './input.js';
import { ArMemberDecoder } from './member-decoder.js';

import { ArMemberLister } from './member-lister.js';

import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool/handler.js';
import type { ToolResult } from '@/core/contracts/tool/result.js';

interface ReadResultRequest {
  readonly archive: ResolvedTarget;
  readonly input: Ro<ArInput>;
}

/** Handler implementing the `ar` tool. */
export class ArHandler extends ArchiveModeHandler implements ToolHandler<ArInput> {
  private readonly creator: ArArchiveWriter = new ArArchiveWriter();

  private readonly decoder: ArMemberDecoder = new ArMemberDecoder();

  private readonly extractor: Ro<ArchiveMemberExtracting> = new ArArchiveExtractor();

  private readonly lister: ArMemberLister = new ArMemberLister();

  public async execute(ctx: Ro<RunContext>, input: Ro<ArInput>): Promise<ToolResult> {
    const archive: ResolvedTarget = await this.resolveArchive(ctx, input);
    if (input.mode !== 'create') {
      return await this.readResult(
        ctx,
        {
          archive,
          input,
        },
      );
    }
    return await this.creator.create(
      ctx,
      input,
      archive,
    );
  }

  private async readResult(
    ctx: Ro<RunContext>,
    request: Ro<ReadResultRequest>,
  ): Promise<ToolResult> {
    const { archive, input } = request;
    const stored: ArchiveMember[] = this.decoder.decode(await this.files.read(ctx, archive.full));
    const chosen: ArchiveMember[] = this.selector.select(stored, input.members);
    if (input.mode === 'list') {
      return this.lister.list(chosen);
    }
    await this.extractor.extract(
      ctx,
      chosen,
      input.directory,
    );
    return this.results.text('', { extracted: chosen.length });
  }
}
