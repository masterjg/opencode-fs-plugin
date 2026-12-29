import type { Buf } from '@/core/support/readonly/buf.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

import { TarArchiveCreator } from './archive/creator.js';

import { TarArchiveExtractor } from './archive/extractor.js';
import type { TarArchivePlan } from './archive/plan.js';
import { TarArchivePreparer } from './archive/preparer.js';

import { TarArchiveReader } from './archive/reader.js';

import type { TarInput } from './input.js';
import { TarMemberLister } from './member-lister.js';

import type { ToolHandler } from '@/core/contracts/tool/handler.js';
import type { ToolResult } from '@/core/contracts/tool/result.js';

/** Handler implementing the `tar` tool. */
export class TarHandler implements ToolHandler<TarInput> {
  private readonly creator: TarArchiveCreator = new TarArchiveCreator();

  private readonly extractor: TarArchiveExtractor = new TarArchiveExtractor();

  private readonly lister: TarMemberLister = new TarMemberLister();

  private readonly preparer: TarArchivePreparer = new TarArchivePreparer();

  private readonly reader: TarArchiveReader = new TarArchiveReader();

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
