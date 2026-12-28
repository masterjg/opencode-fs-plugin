import type { ArArchiveCreating } from './ar-archive-creating.js';
import { ArArchiveExtractor } from './ar-archive-extractor.js';
import { ArArchiveWriter } from './ar-archive-writer.js';
import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { ArchiveMemberExtracting } from '../../core/archive/archive-member-extracting.js';
import { ArchiveModeHandler } from '@/core/archive/archive-mode-handler.js';
import type { ArInput } from './ar-input.js';
import { ArMemberDecoder } from './ar-member-decoder.js';
import type { ArMemberDecoding } from './ar-member-decoding.js';
import { ArMemberLister } from './ar-member-lister.js';
import type { ArMemberListing } from './ar-member-listing.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

interface ReadResultRequest {
  readonly archive: ResolvedTarget;
  readonly input: Ro<ArInput>;
}

/** Handler implementing the `ar` tool. */
export class ArHandler extends ArchiveModeHandler implements ToolHandler<ArInput> {
  private readonly creator: Ro<ArArchiveCreating> = new ArArchiveWriter();

  private readonly decoder: Ro<ArMemberDecoding> = new ArMemberDecoder();

  private readonly extractor: Ro<ArchiveMemberExtracting> = new ArArchiveExtractor();

  private readonly lister: Ro<ArMemberListing> = new ArMemberLister();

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
