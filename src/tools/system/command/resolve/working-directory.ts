import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IsAborted } from '@/tools/system/command/guards/is-aborted.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/**
 * Resolves, validates, and authorizes the command working directory.
 */
export class WorkingDirectory {
  private readonly aborts: IsAborted;

  /**
   * Creates the working directory instance.
   *
   * @param aborts The aborts input.
   */
  public constructor(aborts: IsAborted) {
    this.aborts = aborts;
  }

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async resolve(ctx: Ro<RunContext>, input: Ro<CommandInput>): Promise<ResolvedTarget> {
    const requested: string = input.cwd ?? '.';
    const cwdTarget: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const cwdStats: Stats = await ctx.sandbox.stat(cwdTarget.full, requested);
    if (!cwdStats.isDirectory()) {
      throw new FsError(`cwd is not a directory: "${requested}"`, 'not-directory');
    }
    await ctx.permission.assertExternal([{
      boundary: cwdTarget.full,
      target: cwdTarget,
    }]);
    if (this.aborts.isAborted(ctx.signal)) {
      throw new FsError('command interrupted.', 'interrupted');
    }
    return cwdTarget;
  }
}
