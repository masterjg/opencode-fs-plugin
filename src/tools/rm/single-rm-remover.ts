import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { RmInput } from './rm-input.js';
import type { RmOutcome } from './rm-outcome.js';
import type { RmPathRemover } from './rm-path-remover.js';
import type { RmRemovalStrategy } from './rm-removal-strategy.js';
import type { RmTarget } from './rm-target.js';
import type { RmTargetResolver } from './rm-target-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

const EMPTY_OUTCOME: RmOutcome = {
  removed: [],
  warnings: [],
};

/** Single-path rm remover combining resolution, permission, and strategy. */
export class SingleRmRemover implements RmPathRemover {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly resolver: Ro<RmTargetResolver>;

  private readonly strategy: Ro<RmRemovalStrategy>;

  public constructor(resolver: Ro<RmTargetResolver>, strategy: Ro<RmRemovalStrategy>) {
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
  ): Promise<RmOutcome> {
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

  private failure(input: Ro<RmInput>, error: unknown): RmOutcome {
    if ((input.force ?? false) && this.errors.isMissing(error)) {
      return EMPTY_OUTCOME;
    }
    if (error instanceof FsError) {
      throw error;
    }
    throw this.errors.from(error);
  }

  private async removeTask(
    input: Ro<RmInput>,
    task: Ro<RmTarget>,
    requested: string,
  ): Promise<RmOutcome> {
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
