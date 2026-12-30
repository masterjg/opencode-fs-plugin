import * as path from 'node:path';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Asserts permission entries for archive input and output paths.
 */
export class PathPermissionGranter {
  private readonly nodePath: typeof path = path;

  /**
   * Handles the grant operation.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   */
  public async grant(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): Promise<void> {
    await ctx.permission.assert([{
      boundary: this.nodePath.dirname(target.full),
      target,
    }]);
  }
}
