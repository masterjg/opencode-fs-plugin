import type { Buf } from '@/core/readonly/buf.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { Creator as TarArchiveCreator } from '@/tools/archive/tar/archive/creator.js';
import { Extractor as TarArchiveExtractor } from '@/tools/archive/tar/archive/extractor.js';
import type { Plan as TarArchivePlan } from '@/tools/archive/tar/archive/plan.js';
import { Preparer as TarArchivePreparer } from '@/tools/archive/tar/archive/preparer.js';
import { Reader as TarArchiveReader } from '@/tools/archive/tar/archive/reader.js';
import type { Input as TarInput } from '@/tools/archive/tar/input.js';
import { MemberLister as TarMemberLister } from '@/tools/archive/tar/member-lister.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Handler implementing the `tar` tool.
 */
export class Handler implements ToolHandler<TarInput> {
  private readonly creator: TarArchiveCreator = new TarArchiveCreator();

  private readonly extractor: TarArchiveExtractor = new TarArchiveExtractor();

  private readonly lister: TarMemberLister = new TarMemberLister();

  private readonly preparer: TarArchivePreparer = new TarArchivePreparer();

  private readonly reader: TarArchiveReader = new TarArchiveReader();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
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

  /**
   * Reads the result.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param buffer The buffer input.
   * @returns The resulting value.
   */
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
