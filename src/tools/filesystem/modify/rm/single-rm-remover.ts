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

/**
 * Single-path rm remover combining resolution, permission, and strategy.
 */
export class SingleRmRemover {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly resolver: RmPathResolver;

  private readonly strategy: RmDirectoryRemover;

  /**
   * Creates the single rm remover instance.
   *
   * @param resolver The resolver input.
   * @param strategy The strategy input.
   */
  public constructor(resolver: RmPathResolver, strategy: RmDirectoryRemover) {
    this.resolver = resolver;
    this.strategy = strategy;
  }

  /**
   * Prepares the configured value.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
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

  /**
   * Removes the one.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param requested The requested input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the failure operation.
   *
   * @param input The input argument.
   * @param error The error input.
   * @returns The resulting value.
   */
  private failure(input: Ro<RmInput>, error: unknown): RemovalOutcome {
    if ((input.force ?? false) && this.errors.isMissing(error)) {
      return EMPTY_OUTCOME;
    }
    if (FsError.is(error)) {
      throw error;
    }
    throw this.errors.from(error);
  }

  /**
   * Removes the task.
   *
   * @param input The input argument.
   * @param task The task input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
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

  /**
   * Resolves the target.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param requested The requested input.
   * @returns The resulting value.
   */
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
