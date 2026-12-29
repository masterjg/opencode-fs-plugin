import * as path from 'node:path';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { RemovalOutcome } from '@/core/fs/paths/operations/removal-outcome.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Input as RmdirInput } from './input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Stats } from 'node:fs';

const EMPTY_OUTCOME: RemovalOutcome = {
  removed: [],
  warnings: [],
};

/** Runtime-backed rmdir remover with parent-chain and non-empty handling. */
export class DirectoryRemover extends RuntimeService {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private static assertDirectory(requested: string, stats: Ro<Stats>): void {
    if (stats.isSymbolicLink()) {
      throw new FsError(`"${requested}" is a symlink; use rm to remove the link.`, 'not-directory');
    }
    if (!stats.isDirectory()) {
      throw new FsError(`"${requested}" is not a directory.`, 'not-directory');
    }
  }

  private static canRemoveParent(sandbox: Ro<Sandbox>, current: string): boolean {
    try {
      sandbox.assertSafeToDelete(current);
      return true;
    } catch {
      return false;
    }
  }

  private static permissionEntry(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): PermissionEntry {
    return {
      boundary: target.full,
      resource: ctx.sandbox.resource(target.full),
      target,
    };
  }

  public async removeOne(
    ctx: Ro<RunContext>,
    input: Ro<RmdirInput>,
    requested: string,
  ): Promise<RemovalOutcome> {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested);
    ctx.sandbox.assertSafeToDelete(target.full);
    await ctx.permission.assert([DirectoryRemover.permissionEntry(ctx, target)]);
    const stats: Stats = await ctx.sandbox.lstat(target.full, requested);
    DirectoryRemover.assertDirectory(requested, stats);
    return await this.removeWithParents(
      ctx,
      input,
      requested,
      target,
    );
  }

  private isNonEmpty(error: unknown): boolean {
    const code: string | undefined = this.errors.code(error);
    return code === 'ENOTEMPTY' || code === 'ENOTDIR' || code === 'EEXIST';
  }

  private async removeDirectory(
    requested: string,
    full: string,
    input: Ro<RmdirInput>,
  ): Promise<RemovalOutcome> {
    try {
      await this.runtime.fs.rmdir(full);
    } catch (error: unknown) {
      if (this.isNonEmpty(error) && (input.ignoreNonEmpty ?? false)) {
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

  private async removeParentDirectory(current: string): Promise<boolean> {
    try {
      await this.runtime.fs.rmdir(current);
      return true;
    } catch (error: unknown) {
      if (this.errors.isMissing(error) || this.isNonEmpty(error)) {
        return false;
      }
      throw this.errors.from(error);
    }
  }

  private async removeParentStep(
    ctx: Ro<RunContext>,
    input: Ro<RmdirInput>,
    current: string,
  ): Promise<RemovalOutcome> {
    const { sandbox } = ctx;
    if (!DirectoryRemover.canRemoveParent(sandbox, current)) {
      return EMPTY_OUTCOME;
    }
    const target: ResolvedTarget = await sandbox.resolveExisting(current);
    await ctx.permission.assert([DirectoryRemover.permissionEntry(ctx, target)]);
    if (!await this.removeParentDirectory(current)) {
      return EMPTY_OUTCOME;
    }
    const label: string = sandbox.resource(current);
    const rest: RemovalOutcome = await this.removeParentStep(
      ctx,
      input,
      path.dirname(current),
    );
    return {
      removed: [label, ...rest.removed],
      warnings: input.verbose ?? false
        ? [`rmdir: removing directory, '${label}'`, ...rest.warnings]
        : rest.warnings,
    };
  }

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
    const parents: RemovalOutcome = await this.removeParentStep(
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
