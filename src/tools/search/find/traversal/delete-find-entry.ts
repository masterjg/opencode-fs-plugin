import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SafeFindTargetResolver } from '@/tools/search/find/traversal/safe-find-target-resolver.js';
import type { Stats } from 'node:fs';

const BOUNDARY_KIND = 'file';

/**
 * Deletes one resolved find match with find-action ordering and checks.
 */
export class DeleteFindEntry {
  private readonly boundaryKind: 'file' = BOUNDARY_KIND;

  private readonly errors: ErrorNormalizer = new ErrnoErrorNormalizer();

  private readonly targets: SafeFindTargetResolver = new SafeFindTargetResolver();

  /**
   * Removes one matched entry and returns its requested path.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async delete(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    requested: string,
  ): Promise<string> {
    const target: ResolvedTarget = await this.targets.resolve(ctx, requested);
    const stats: Stats = await ctx.sandbox.lstat(target.full, requested);
    const entry: PermissionEntry = this.permissionEntry(
      ctx,
      target,
      stats,
    );
    await ctx.permissionFor('fs_rm').assert([entry]);
    await this.remove(
      ctx.runtime,
      input,
      target.full,
      stats,
    );
    return requested;
  }

  /**
   * Normalizes filesystem failures through the error mapper.
   *
   * @param call The call input.
   */
  private async mapErrors(call: () => Promise<void>): Promise<void> {
    try {
      await call();
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }

  /**
   * Builds the permission entry for one delete target.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param stats The stats input.
   * @returns The resulting value.
   */
  private permissionEntry(
    ctx: Ro<RunContext>,
    target: ResolvedTarget,
    stats: Ro<Stats>,
  ): PermissionEntry {
    return {
      boundary: stats.isDirectory()
        ? target.full
        : ctx.sandbox.boundaryFor(target.full, this.boundaryKind),
      resource: ctx.sandbox.resource(target.full),
      target,
    };
  }

  /**
   * Unlinks files or removes directories recursively when allowed.
   *
   * @param runtime The runtime input.
   * @param input The input argument.
   * @param full The full input.
   * @param stats The stats input.
   */
  private async remove(
    runtime: Ro<Runtime>,
    input: Ro<FindInput>,
    full: string,
    stats: Ro<Stats>,
  ): Promise<void> {
    if (!stats.isDirectory()) {
      await this.mapErrors(async (): Promise<void> => await runtime.fs.unlink(full));
      return;
    }
    if (input.recursive ?? false) {
      await this.mapErrors(async (): Promise<void> => await runtime.fs.rm(full, {
        force: false,
        recursive: true,
      }));
      return;
    }
    throw new FsError(`"${full}" is a directory; use recursive: true or dir: true.`, 'not-file');
  }
}
