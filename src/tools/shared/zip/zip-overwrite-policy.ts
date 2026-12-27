import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipEntryOverwritePolicy } from './zip-entry-overwrite-policy.js';
import type { ZipOverwriteOptions } from './zip-overwrite-options.js';

const MISSING_RESULT = false;

/** Applies ZIP extraction overwrite and skip-on-existing policies. */
export class ZipOverwritePolicy implements ZipEntryOverwritePolicy {
  private readonly missingResult: boolean = MISSING_RESULT;

  public async shouldSkip(
    ctx: Ro<RunContext>,
    input: Ro<ZipOverwriteOptions>,
    full: string,
    plannedPaths: Ro<Set<string>>,
  ): Promise<boolean> {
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
  }

  private async destinationExists(
    ctx: Ro<RunContext>,
    full: string,
    plannedPaths: Ro<Set<string>>,
  ): Promise<boolean> {
    const planned: boolean = plannedPaths.has(full);
    return planned || await this.pathExists(ctx, full);
  }

  private async overwriteBlocked(
    ctx: Ro<RunContext>,
    input: Ro<ZipOverwriteOptions>,
    full: string,
  ): Promise<boolean> {
    const overwrite: boolean = input.overwrite ?? false;
    return !overwrite && await this.pathExists(ctx, full);
  }

  private async pathExists(ctx: Ro<RunContext>, full: string): Promise<boolean> {
    try {
      await ctx.runtime.fs.lstat(full);
      return true;
    } catch {
      return this.missingResult;
    }
  }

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
