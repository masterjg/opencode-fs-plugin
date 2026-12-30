import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { MemberExtracting as ArchiveMemberExtracting } from '@/core/archive/members/member-extracting.js';
import { Handler as ArchiveModeHandler } from '@/core/archive/mode/handler.js';
import type { Archive as CpioArchive } from '@/tools/archive/cpio/archive/archive.js';
import { Extractor as CpioArchiveExtractor } from '@/tools/archive/cpio/archive/extractor.js';
import { Writer as CpioArchiveWriter } from '@/tools/archive/cpio/archive/writer.js';
import type { Input as CpioInput } from '@/tools/archive/cpio/input.js';
import { Lister as CpioMemberLister } from '@/tools/archive/cpio/member/lister.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { IO } from '@/core/contracts/io.js';
import { CpioDecoder as NewcCpioDecoder } from '@/tools/archive/cpio/newc/cpio-decoder.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

interface ExtractResultRequest {
  readonly input: Ro<CpioInput>;
  readonly selected: Ro<readonly ArchiveMember[]>;
}

/**
 * Handler implementing the `cpio` tool.
 */
export class Handler extends ArchiveModeHandler implements ToolHandler<CpioInput> {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly creator: CpioArchiveWriter = new CpioArchiveWriter();

  private readonly decoder: NewcCpioDecoder = new NewcCpioDecoder();

  private readonly extractor: Ro<ArchiveMemberExtracting> = new CpioArchiveExtractor();

  private readonly lister: CpioMemberLister = new CpioMemberLister();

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

  /**
   * Handles the extract result operation.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the selected entries operation.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param full The full input.
   * @returns The resulting value.
   */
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
