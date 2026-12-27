import type { ArchiveFileReading } from '@/tools/shared/archive/archive-file-reading.js';
import type { ArchiveInputResolving } from '@/tools/shared/archive/archive-input-resolving.js';
import type { ArchivePathGranting } from '@/tools/shared/archive/archive-path-granting.js';
import { ArchivePathPermissionGranter } from '@/tools/shared/archive/grant-archive-path.js';
import { ArchiveTargetModeResolver } from '@/tools/shared/archive/resolve-archive-input.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CpioArchive } from './cpio-archive.js';
import type { CpioArchiveCreating } from './cpio-archive-creating.js';
import type { CpioArchiveExtracting } from './cpio-archive-extracting.js';
import { CpioArchiveExtractor } from './extract-cpio-archive.js';
import { CpioArchiveWriter } from './create-cpio-archive.js';
import type { CpioDecoding } from './cpio-decoding.js';
import type { CpioInput } from './cpio-input.js';
import type { CpioMember } from './cpio-member.js';
import { CpioMemberLister } from './list-cpio-members.js';
import type { CpioMemberListing } from './cpio-member-listing.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { IO } from '@/core/contracts/io.js';
import type { NamedMemberSelecting } from '@/tools/shared/archive/named-member-selecting.js';
import { NameFilterSelector } from '@/tools/shared/archive/select-named.js';
import { NewcCpioDecoder } from './decode-cpio.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from '@/tools/shared/archive/read-archive-file.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

interface ExtractResultRequest {
  readonly input: Ro<CpioInput>;
  readonly selected: Ro<readonly CpioMember[]>;
}

/** Handler implementing the `cpio` tool. */
export class CpioHandler implements ToolHandler<CpioInput> {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly creator: Ro<CpioArchiveCreating> = new CpioArchiveWriter();

  private readonly decoder: Ro<CpioDecoding> = new NewcCpioDecoder();

  private readonly extractor: Ro<CpioArchiveExtracting> = new CpioArchiveExtractor();

  private readonly files: Ro<ArchiveFileReading> = new RuntimeArchiveFileReader();

  private readonly grants: Ro<ArchivePathGranting> = new ArchivePathPermissionGranter();

  private readonly inputs: Ro<ArchiveInputResolving> = new ArchiveTargetModeResolver();

  private readonly lister: Ro<CpioMemberListing> = new CpioMemberLister();

  private readonly results: Ro<ResultFactory> = new BufferResultFactory();

  private readonly selector: Ro<NamedMemberSelecting> = new NameFilterSelector();

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const archive = await this.inputs.resolve(ctx, { archive: input.archive, mode: input.mode });
    await this.grants.grant(ctx, archive);
    if (input.mode === 'create') {
      return await this.creator.create(
        ctx,
        input,
        io,
        archive,
      );
    }
    const selected: CpioMember[] = await this.selectedEntries(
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
      .map((entry: Ro<CpioMember>): string => entry.name)
      .join('\n');
    return this.results.text(request.input.verbose ?? false ? `${names}\n` : '', {
      extracted: request.selected.length,
    });
  }

  private async selectedEntries(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    full: string,
  ): Promise<CpioMember[]> {
    const buffer: Buffer = await this.files.read(ctx, full);
    const decoded: CpioArchive = this.decoder.decode(buffer);
    this.abort.check(ctx.signal);
    return this.selector.select(decoded.entries, input.members);
  }
}
