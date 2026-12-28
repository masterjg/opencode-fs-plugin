import type { AbortDetecting } from '../../core/runtime/abort/abort-detecting.js';
import type { CommandInput } from './command-input.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';
import type { WorkingDirectoryResolver } from './working-directory-resolver.js';

/** Resolves, validates, and authorizes the command working directory. */
export class ResolveWorkingDirectory implements WorkingDirectoryResolver {
  private readonly aborts: Ro<AbortDetecting>;

  public constructor(aborts: Ro<AbortDetecting>) {
    this.aborts = aborts;
  }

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
