import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { RemovalOutcome } from '@/core/fs/paths/operations/removal-outcome.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Input as RmdirInput } from '@/tools/filesystem/modify/rmdir/input.js';
import { RmdirPermissionEntry } from '@/tools/filesystem/modify/rmdir/rmdir-permission-entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';

const EMPTY_OUTCOME: RemovalOutcome = {
  removed: [],
  warnings: [],
};

/**
 * Removes the ancestor directory chain for rmdir --parents.
 */
export class ParentChainRemover extends RuntimeService {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  /**
   * Checks whether a parent path may be removed.
   *
   * @param sandbox The sandbox input.
   * @param current The current input.
   * @returns The resulting value.
   */
  private static canRemoveParent(sandbox: Ro<Sandbox>, current: string): boolean {
    try {
      sandbox.assertSafeToDelete(current);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Checks whether an error code reports a non-empty directory.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  public isNonEmpty(error: unknown): boolean {
    const code: string | undefined = this.errors.code(error);
    return code === 'ENOTEMPTY' || code === 'ENOTDIR' || code === 'EEXIST';
  }

  /**
   * Removes authorized ancestors starting at the given path.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param current The current input.
   * @returns The resulting value.
   */
  public async removeAncestors(
    ctx: Ro<RunContext>,
    input: Ro<RmdirInput>,
    current: string,
  ): Promise<RemovalOutcome> {
    return await this.removeParentStep(
      ctx,
      input,
      current,
    );
  }

  /**
   * Removes the parent directory.
   *
   * @param current The current input.
   * @returns The resulting value.
   */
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

  /**
   * Removes the parent step.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param current The current input.
   * @returns The resulting value.
   */
  private async removeParentStep(
    ctx: Ro<RunContext>,
    input: Ro<RmdirInput>,
    current: string,
  ): Promise<RemovalOutcome> {
    const { sandbox } = ctx;
    if (!ParentChainRemover.canRemoveParent(sandbox, current)) {
      return EMPTY_OUTCOME;
    }
    const target: ResolvedTarget = await sandbox.resolveExisting(current);
    await ctx.permission.assert([RmdirPermissionEntry.for(ctx, target)]);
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
}
