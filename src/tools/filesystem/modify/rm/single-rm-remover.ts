import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { RemovalOutcome } from '@/core/fs/paths/operations/removal-outcome.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { DirectoryRemover as RmDirectoryRemover } from '@/tools/filesystem/modify/rm/directory-remover.js';

import type { Input as RmInput } from '@/tools/filesystem/modify/rm/input.js';
import type { PathResolver as RmPathResolver } from '@/tools/filesystem/modify/rm/path-resolver.js';
import type { Target as RmTarget } from '@/tools/filesystem/modify/rm/target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

const EMPTY_OUTCOME: RemovalOutcome = {
  removed: [],
  warnings: [],
};

/** Single-path rm remover combining resolution, permission, and strategy. */
export class SingleRmRemover {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly resolver: RmPathResolver;

  private readonly strategy: RmDirectoryRemover;

  public constructor(resolver: RmPathResolver, strategy: RmDirectoryRemover) {
    this.resolver = resolver;
    this.strategy = strategy;
  }

  private static async prepare(
    ctx: Ro<RunContext>,
    target: Ro<ResolvedTarget>,
    requested: string,
  ): Promise<RmTarget> {
    ctx.sandbox.assertSafeToDelete(target.full);
    const stats: Stats = await ctx.sandbox.lstat(target.full, requested);
    await ctx.permission.assert([{
      boundary: stats.isDirectory() && !stats.isSymbolicLink()
        ? target.full
        : ctx.sandbox.boundaryFor(target.full, 'file'),
      resource: ctx.sandbox.resource(target.full),
      target,
    }]);
    return {
      requested,
      stats,
      target,
    };
  }

  public async removeOne(
    ctx: Ro<RunContext>,
    input: Ro<RmInput>,
    requested: string,
  ): Promise<RemovalOutcome> {
    const target = await this.resolveTarget(
      ctx,
      input,
      requested,
    );
    if (typeof target === 'undefined') {
      return EMPTY_OUTCOME;
    }
    const task: RmTarget = await SingleRmRemover.prepare(
      ctx,
      target,
      requested,
    );
    return await this.removeTask(
      input,
      task,
      requested,
    );
  }

  private failure(input: Ro<RmInput>, error: unknown): RemovalOutcome {
    if ((input.force ?? false) && this.errors.isMissing(error)) {
      return EMPTY_OUTCOME;
    }
    if (FsError.is(error)) {
      throw error;
    }
    throw this.errors.from(error);
  }

  private async removeTask(
    input: Ro<RmInput>,
    task: Ro<RmTarget>,
    requested: string,
  ): Promise<RemovalOutcome> {
    try {
      await this.strategy.delete(task, input);
    } catch (error: unknown) {
      return this.failure(input, error);
    }
    return {
      removed: [requested],
      warnings: input.verbose ?? false ? [`removed '${requested}'`] : [],
    };
  }

  private async resolveTarget(
    ctx: Ro<RunContext>,
    input: Ro<RmInput>,
    requested: string,
  ): Promise<ResolvedTarget | undefined> {
    return await this.resolver.resolve(
      ctx,
      requested,
      input.force ?? false,
    );
  }
}
