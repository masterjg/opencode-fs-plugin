import type { ArchiveInputResolving } from '@/tools/shared/archive/archive-input-resolving.js';
import { ArchiveTargetModeResolver } from '@/tools/shared/archive/archive-target-mode-resolver.js';
import type { IO } from '@/core/contracts/io.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';
import type { ZipArchiveCreating } from './zip-archive-creating.js';
import type { ZipInput } from './zip-input.js';
import type { ZipMember } from '@/tools/shared/zip/zip-member.js';
import type { ZipPathArchiveCreation } from '@/tools/shared/zip/zip-path-archive-creation.js';
import { ZipPathArchiveCreator } from '@/tools/shared/zip/zip-path-archive-creator.js';
import type { ZipSourceCollecting } from './zip-source-collecting.js';
import { ZipSourceCollector } from './zip-source-collector.js';
import type { ZipStreamArchiveCreation } from '@/tools/shared/zip/zip-stream-archive-creation.js';
import { ZipStreamArchiveCreator } from '@/tools/shared/zip/zip-stream-archive-creator.js';

/** Routes ZIP creation to path collection or stream input handling. */
export class ZipArchiveCreator implements ZipArchiveCreating {
  private readonly inputs: Ro<ArchiveInputResolving> = new ArchiveTargetModeResolver();

  private readonly paths: Ro<ZipPathArchiveCreation> = new ZipPathArchiveCreator();

  private readonly sources: Ro<ZipSourceCollecting> = new ZipSourceCollector();

  private readonly streams: Ro<ZipStreamArchiveCreation> = new ZipStreamArchiveCreator();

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
    const members: ZipMember[] = await this.sources.collect(ctx, paths);
    return await this.paths.create(
      ctx,
      input,
      members,
      archive,
    );
  }
}
