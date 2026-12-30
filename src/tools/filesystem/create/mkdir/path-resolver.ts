
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const DIRECTORY = 'directory';

/**
 * Symlink-aware mkdir target resolver that asserts permission entries.
 */
export class PathResolver {
  private readonly kind = DIRECTORY;

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async resolve(ctx: Ro<RunContext>, requested: string): Promise<ResolvedTarget> {
    const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(requested);
    await ctx.permission.assert([{
      boundary: ctx.sandbox.boundaryFor(target.full, this.kind),
      resource: ctx.sandbox.resource(target.full),
      target,
    }]);
    return target;
  }
}
