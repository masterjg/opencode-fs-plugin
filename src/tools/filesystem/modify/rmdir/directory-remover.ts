import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { ParentChainRemover } from '@/tools/filesystem/modify/rmdir/parent-chain-remover.js';
import type { RemovalOutcome } from '@/core/fs/paths/operations/removal-outcome.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Input as RmdirInput } from '@/tools/filesystem/modify/rmdir/input.js';
import { RmdirPermissionEntry } from '@/tools/filesystem/modify/rmdir/rmdir-permission-entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';

/**
 * Runtime-backed rmdir remover with parent-chain and non-empty handling.
 */
export class DirectoryRemover extends RuntimeService {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly parents: ParentChainRemover;

  /**
   * Creates a directory remover with ancestor removal support.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    this.parents = new ParentChainRemover(runtime);
  }

  /**
   * Asserts the directory.
   *
   * @param requested The requested input.
   * @param stats The stats input.
   */
  private static assertDirectory(requested: string, stats: Ro<Stats>): void {
    if (stats.isSymbolicLink()) {
      throw new FsError(`"${requested}" is a symlink; use rm to remove the link.`, 'not-directory');
    }
    if (!stats.isDirectory()) {
      throw new FsError(`"${requested}" is not a directory.`, 'not-directory');
    }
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
    input: Ro<RmdirInput>,
    requested: string,
  ): Promise<RemovalOutcome> {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested);
    ctx.sandbox.assertSafeToDelete(target.full);
    await ctx.permission.assert([RmdirPermissionEntry.for(ctx, target)]);
    const stats: Stats = await ctx.sandbox.lstat(target.full, requested);
    DirectoryRemover.assertDirectory(requested, stats);
    return await this.removeWithParents(
      ctx,
      input,
      requested,
      target,
    );
  }

  /**
   * Removes the directory.
   *
   * @param requested The requested input.
   * @param full The full input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async removeDirectory(
    requested: string,
    full: string,
    input: Ro<RmdirInput>,
  ): Promise<RemovalOutcome> {
    try {
      await this.runtime.fs.rmdir(full);
    } catch (error: unknown) {
      if (this.parents.isNonEmpty(error) && (input.ignoreNonEmpty ?? false)) {
        return {
          removed: [],
          warnings: [`rmdir: ignoring non-empty directory '${requested}'`],
        };
      }
      throw this.errors.from(error);
    }
    return {
      removed: [requested],
      warnings: input.verbose ?? false ? [`rmdir: removing directory, '${requested}'`] : [],
    };
  }

  /**
   * Removes the with parents.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param requested The requested input.
   * @param target The target input.
   * @returns The resulting value.
   */
  private async removeWithParents(
    ctx: Ro<RunContext>,
    input: Ro<RmdirInput>,
    requested: string,
    target: Ro<ResolvedTarget>,
  ): Promise<RemovalOutcome> {
    const outcome: RemovalOutcome = await this.removeDirectory(
      requested,
      target.full,
      input,
    );
    if (outcome.removed.length === CollectionSizes.empty || !(input.parents ?? false)) {
      return outcome;
    }
    const parents: RemovalOutcome = await this.parents.removeAncestors(
      ctx,
      input,
      path.dirname(target.full),
    );
    return {
      removed: [...outcome.removed, ...parents.removed],
      warnings: [...outcome.warnings, ...parents.warnings],
    };
  }
}
