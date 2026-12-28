import type { Buf } from '@/core/support/readonly/buf.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TarArchiveCreating } from './tar-archive-creating.js';
import { TarArchiveCreator } from './tar-archive-creator.js';
import type { TarArchiveExtracting } from './tar-archive-extracting.js';
import { TarArchiveExtractor } from './tar-archive-extractor.js';
import type { TarArchivePlan } from './tar-archive-plan.js';
import { TarArchivePreparer } from './tar-archive-preparer.js';
import type { TarArchivePreparing } from './tar-archive-preparing.js';
import { TarArchiveReader } from './tar-archive-reader.js';
import type { TarArchiveReading } from './tar-archive-reading.js';
import type { TarInput } from './tar-input.js';
import { TarMemberLister } from './tar-member-lister.js';
import type { TarMemberListing } from './tar-member-listing.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handler implementing the `tar` tool. */
export class TarHandler implements ToolHandler<TarInput> {
  private readonly creator: Ro<TarArchiveCreating> = new TarArchiveCreator();

  private readonly extractor: Ro<TarArchiveExtracting> = new TarArchiveExtractor();

  private readonly lister: Ro<TarMemberListing> = new TarMemberLister();

  private readonly preparer: Ro<TarArchivePreparing> = new TarArchivePreparer();

  private readonly reader: Ro<TarArchiveReading> = new TarArchiveReader();

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const plan: TarArchivePlan = await this.preparer.prepare(ctx, input);
    if (input.mode === 'create') {
      return await this.creator.create(
        ctx,
        input,
        io,
        plan,
      );
    }
    const buffer: Buffer = await this.reader.read(
      ctx,
      plan.archive.full,
      plan.useGzip,
    );
    return await this.readResult(
      ctx,
      input,
      buffer,
    );
  }

  private async readResult(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    buffer: Buf,
  ): Promise<ToolResult> {
    if (input.mode === 'list') {
      return await this.lister.list(
        ctx,
        input.archive,
        buffer,
      );
    }
    return await this.extractor.extract(
      ctx,
      input,
      buffer,
    );
  }
}
