
import { TargetModeResolver as ArchiveTargetModeResolver } from '@/core/archive/extraction/target-mode-resolver.js';
import type { IO } from '@/core/contracts/io.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

import type { Input as ZipInput } from './input.js';

import { PathArchiveCreator as ZipPathArchiveCreator } from '@/core/archive/zip/writing/path-archive-creator.js';

import { SourceCollector as ZipSourceCollector } from './source-collector.js';

import { StreamArchiveCreator as ZipStreamArchiveCreator } from '@/core/archive/zip/writing/stream-archive-creator.js';

/** Routes ZIP creation to path collection or stream input handling. */
export class ArchiveCreator {
  private readonly inputs: ArchiveTargetModeResolver = new ArchiveTargetModeResolver();

  private readonly paths: ZipPathArchiveCreator = new ZipPathArchiveCreator();

  private readonly sources: ZipSourceCollector = new ZipSourceCollector();

  private readonly streams: ZipStreamArchiveCreator = new ZipStreamArchiveCreator();

  private readonly zero: number = ZERO;

  public async create(
    ctx: Ro<RunContext>,
    input: Ro<ZipInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const archive: ResolvedTarget = await this.inputs.resolve(ctx, {
      archive: input.archive,
      mode: 'create',
    });
    const paths: readonly string[] = input.paths ?? [];
    if (paths.length === this.zero) {
      return await this.streams.create(
        ctx,
        input,
        io,
        archive,
      );
    }
    const members: SourceMember[] = await this.sources.collect(ctx, paths);
    return await this.paths.create(
      ctx,
      input,
      members,
      archive,
    );
  }
}
