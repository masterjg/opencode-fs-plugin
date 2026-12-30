
import { ArchiveExtractor as ArArchiveExtractor } from '@/tools/archive/ar/archive-extractor.js';
import { ArchiveWriter as ArArchiveWriter } from '@/tools/archive/ar/archive-writer.js';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { MemberExtracting as ArchiveMemberExtracting } from '@/core/archive/members/member-extracting.js';
import { Handler as ArchiveModeHandler } from '@/core/archive/mode/handler.js';
import type { Input as ArInput } from '@/tools/archive/ar/input.js';
import { MemberDecoder as ArMemberDecoder } from '@/tools/archive/ar/member-decoder.js';
import { MemberLister as ArMemberLister } from '@/tools/archive/ar/member-lister.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

interface ReadResultRequest {
  readonly archive: ResolvedTarget;
  readonly input: Ro<ArInput>;
}

/**
 * Handler implementing the `ar` tool.
 */
export class Handler extends ArchiveModeHandler implements ToolHandler<ArInput> {
  private readonly creator: ArArchiveWriter = new ArArchiveWriter();

  private readonly decoder: ArMemberDecoder = new ArMemberDecoder();

  private readonly extractor: Ro<ArchiveMemberExtracting> = new ArArchiveExtractor();

  private readonly lister: ArMemberLister = new ArMemberLister();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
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

  /**
   * Reads the result.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @returns The resulting value.
   */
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
