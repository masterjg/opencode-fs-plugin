import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { ArchiveMemberExtracting } from '../../core/archive/archive-member-extracting.js';
import { ArchiveModeHandler } from '@/core/archive/archive-mode-handler.js';
import type { CpioArchive } from './cpio-archive.js';
import type { CpioArchiveCreating } from './cpio-archive-creating.js';
import { CpioArchiveExtractor } from './cpio-archive-extractor.js';
import { CpioArchiveWriter } from './cpio-archive-writer.js';
import type { CpioDecoding } from './cpio-decoding.js';
import type { CpioInput } from './cpio-input.js';
import { CpioMemberLister } from './cpio-member-lister.js';
import type { CpioMemberListing } from './cpio-member-listing.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { IO } from '@/core/contracts/io.js';
import { NewcCpioDecoder } from './newc-cpio-decoder.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

interface ExtractResultRequest {
  readonly input: Ro<CpioInput>;
  readonly selected: Ro<readonly ArchiveMember[]>;
}

/** Handler implementing the `cpio` tool. */
export class CpioHandler extends ArchiveModeHandler implements ToolHandler<CpioInput> {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly creator: Ro<CpioArchiveCreating> = new CpioArchiveWriter();

  private readonly decoder: Ro<CpioDecoding> = new NewcCpioDecoder();

  private readonly extractor: Ro<ArchiveMemberExtracting> = new CpioArchiveExtractor();

  private readonly lister: Ro<CpioMemberListing> = new CpioMemberLister();

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const archive: ResolvedTarget = await this.resolveArchive(ctx, input);
    if (input.mode === 'create') {
      return await this.creator.create(
        ctx,
        input,
        io,
        archive,
      );
    }
    const selected: ArchiveMember[] = await this.selectedEntries(
      ctx,
      input,
      archive.full,
    );
    if (input.mode === 'list') {
      return this.lister.list(input.archive, selected);
    }
    return await this.extractResult(ctx, { input, selected });
  }

  private async extractResult(
    ctx: Ro<RunContext>,
    request: Ro<ExtractResultRequest>,
  ): Promise<ToolResult> {
    await this.extractor.extract(
      ctx,
      request.selected,
      request.input.directory,
    );
    const names: string = request.selected
      .map((entry: Ro<ArchiveMember>): string => entry.name)
      .join('\n');
    return this.results.text(request.input.verbose ?? false ? `${names}\n` : '', {
      extracted: request.selected.length,
    });
  }

  private async selectedEntries(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    full: string,
  ): Promise<ArchiveMember[]> {
    const buffer: Buffer = await this.files.read(ctx, full);
    const decoded: CpioArchive = this.decoder.decode(buffer);
    this.abort.check(ctx.signal);
    return this.selector.select(decoded.entries, input.members);
  }
}
