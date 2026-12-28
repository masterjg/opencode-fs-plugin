import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import { NotFoundTolerantStatsReader } from '@/core/fs/paths/not-found-tolerant-stats-reader.js';
import type { PathTargetPreparing } from './path-target-preparing.js';
import type { PreparedPath } from './prepared-path.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileTargetCreator } from '@/core/fs/paths/runtime-file-target-creator.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';

/** Base for runtime-backed path operators that prepare targets before changing them. */
export abstract class RuntimePathOperator extends RuntimeService implements PathTargetPreparing {
  protected readonly errors: Ro<ErrorNormalizer>;

  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    this.errors = new ErrnoErrorNormalizer();
  }

  public async prepare(
    ctx: Ro<RunContext>,
    requested: string,
    noDereference: boolean,
    noCreate: boolean,
  ): Promise<PreparedPath> {
    const target: ResolvedTarget = noDereference
      ? await ctx.sandbox.resolveForCreate(requested)
      : await ctx.sandbox.resolveForWrite(requested);
    const stats: Stats | undefined = await new NotFoundTolerantStatsReader().read(
      ctx.sandbox,
      target.full,
      target.requested,
    );
    const kind: 'directory' | 'file' = stats?.isDirectory() ?? false ? 'directory' : 'file';
    await ctx.permission.assert([{
      boundary: ctx.sandbox.boundaryFor(target.full, kind),
      target,
    }]);
    if (typeof stats === 'undefined' && !noCreate) {
      return { stats: await this.createTarget(ctx, target), target };
    }
    return { stats, target };
  }

  private async createTarget(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): Promise<Stats> {
    const creator = new RuntimeFileTargetCreator(
      new ErrorMappingFsCallRunner(this.errors),
    );
    return await creator.create(
      this.runtime,
      ctx.sandbox,
      target.full,
      target.requested,
    );
  }
}
