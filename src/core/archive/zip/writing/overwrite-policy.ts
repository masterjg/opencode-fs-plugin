import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { OverwriteOptions as ZipOverwriteOptions } from '@/core/archive/zip/writing/overwrite-options.js';

const MISSING_RESULT = false;

/**
 * Applies ZIP extraction overwrite and skip-on-existing policies.
 */
export class OverwritePolicy {
  private readonly missingResult: boolean = MISSING_RESULT;

  /**
   * Handles the should skip operation.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param full The full input.
   * @param plannedPaths The planned paths input.
   * @returns The resulting value.
   */
  public readonly shouldSkip: (
    ctx: Ro<RunContext>,
    input: Ro<ZipOverwriteOptions>,
    full: string,
    plannedPaths: Ro<Set<string>>,
  ) => Promise<boolean> = async (
    ctx,
    input,
    full,
    plannedPaths,
  ): Promise<boolean> => {
    if (await this.skipByPolicy(
      input,
      plannedPaths,
      ctx,
      full,
    )) {
      return true;
    }
    if (await this.overwriteBlocked(
      ctx,
      input,
      full,
    )) {
      throw new FsError(`File exists: "${full}"`, 'exists');
    }
    return false;
  };

  /**
   * Handles the destination exists operation.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param plannedPaths The planned paths input.
   * @returns The resulting value.
   */
  private async destinationExists(
    ctx: Ro<RunContext>,
    full: string,
    plannedPaths: Ro<Set<string>>,
  ): Promise<boolean> {
    const planned: boolean = plannedPaths.has(full);
    return planned || await this.pathExists(ctx, full);
  }

  /**
   * Handles the overwrite blocked operation.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param full The full input.
   * @returns The resulting value.
   */
  private async overwriteBlocked(
    ctx: Ro<RunContext>,
    input: Ro<ZipOverwriteOptions>,
    full: string,
  ): Promise<boolean> {
    const overwrite: boolean = input.overwrite ?? false;
    return !overwrite && await this.pathExists(ctx, full);
  }

  /**
   * Handles the path exists operation.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @returns The resulting value.
   */
  private async pathExists(ctx: Ro<RunContext>, full: string): Promise<boolean> {
    return await ctx.runtime.fs.lstat(full).then(
      (): boolean => true,
      (): boolean => this.missingResult,
    );
  }

  /**
   * Handles the skip by policy operation.
   *
   * @param input The input argument.
   * @param plannedPaths The planned paths input.
   * @param ctx The ctx input.
   * @param full The full input.
   * @returns The resulting value.
   */
  private async skipByPolicy(
    input: Ro<ZipOverwriteOptions>,
    plannedPaths: Ro<Set<string>>,
    ctx: Ro<RunContext>,
    full: string,
  ): Promise<boolean> {
    const noOverwrite: boolean = input.noOverwrite ?? false;
    return noOverwrite && await this.destinationExists(
      ctx,
      full,
      plannedPaths,
    );
  }
}
