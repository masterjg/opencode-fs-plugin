import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { FindEntryDeleting } from './find-entry-deleting.js';
import type { FindInput } from './find-input.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SafeFindTargetResolver } from './safe-find-target-resolver.js';
import type { SafeFindTargetResolving } from './safe-find-target-resolving.js';
import type { Stats } from 'node:fs';

const BOUNDARY_KIND = 'file';

/** Deletes one resolved find match with find-action ordering and checks. */
export class DeleteFindEntry implements FindEntryDeleting {
  private readonly boundaryKind: 'file' = BOUNDARY_KIND;

  private readonly errors: ErrorNormalizer = new ErrnoErrorNormalizer();

  private readonly targets: Ro<SafeFindTargetResolving> = new SafeFindTargetResolver();

  /** Removes one matched entry and returns its requested path. */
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

  /** Normalizes filesystem failures through the error mapper. */
  private async mapErrors(call: () => Promise<void>): Promise<void> {
    try {
      await call();
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }

  /** Builds the permission entry for one delete target. */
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

  /** Unlinks files or removes directories recursively when allowed. */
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
