import type { ArArchiveCreating } from './ar-archive-creating.js';
import type { ArArchiveExtracting } from './ar-archive-extracting.js';
import { ArArchiveExtractor } from './extract-ar-archive.js';
import { ArArchiveWriter } from './create-ar-archive.js';
import type { ArchiveFileReading } from '@/tools/shared/archive/archive-file-reading.js';
import type { ArchiveInputResolving } from '@/tools/shared/archive/archive-input-resolving.js';
import type { ArchivePathGranting } from '@/tools/shared/archive/archive-path-granting.js';
import { ArchiveTargetModeResolver } from '@/tools/shared/archive/resolve-archive-input.js';
import type { ArInput } from './ar-input.js';
import type { ArMember } from './ar-member.js';
import { ArMemberDecoder } from './read-ar-members.js';
import type { ArMemberDecoding } from './ar-member-decoding.js';
import { ArMemberLister } from './list-ar-members.js';
import type { ArMemberListing } from './ar-member-listing.js';
import { ArPathPermissionGranter } from './grant-ar-path.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { NamedMemberSelecting } from '@/tools/shared/archive/named-member-selecting.js';
import { NameFilterSelector } from '@/tools/shared/archive/select-named.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from '@/tools/shared/archive/read-archive-file.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handler implementing the `ar` tool. */
export class ArHandler implements ToolHandler<ArInput> {
  private readonly creator: Ro<ArArchiveCreating> = new ArArchiveWriter();

  private readonly decoder: Ro<ArMemberDecoding> = new ArMemberDecoder();

  private readonly extractor: Ro<ArArchiveExtracting> = new ArArchiveExtractor();

  private readonly files: Ro<ArchiveFileReading> = new RuntimeArchiveFileReader();

  private readonly grants: Ro<ArchivePathGranting> = new ArPathPermissionGranter();

  private readonly inputs: Ro<ArchiveInputResolving> = new ArchiveTargetModeResolver();

  private readonly lister: Ro<ArMemberListing> = new ArMemberLister();

  private readonly results: Ro<ResultFactory> = new BufferResultFactory();

  private readonly selector: Ro<NamedMemberSelecting> = new NameFilterSelector();

  public async execute(ctx: Ro<RunContext>, input: Ro<ArInput>): Promise<ToolResult> {
    const archive = await this.inputs.resolve(ctx, {
      archive: input.archive,
      mode: input.mode,
    });
    await this.grants.grant(ctx, archive);
    if (input.mode === 'create') {
      return await this.creator.create(
        ctx,
        input,
        archive,
      );
    }
    const stored: ArMember[] = this.decoder.decode(await this.files.read(ctx, archive.full));
    const chosen: ArMember[] = this.selector.select(stored, input.members);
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
