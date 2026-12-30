import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ResolveOptions as SandboxResolveOptions } from '@/core/sandbox/workspace/resolve-options.js';

/**
 * Resolves existing find targets and rejects unsafe deletion paths.
 */
export class SafeFindTargetResolver {
  private readonly options: Ro<SandboxResolveOptions> = {};

  /**
   * Resolves one target and asserts it is safe to delete.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public readonly resolve: (ctx: Ro<RunContext>, requested: string) => Promise<ResolvedTarget> = async (
    ctx: Ro<RunContext>,
    requested: string,
  ): Promise<ResolvedTarget> => {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, this.options);
    ctx.sandbox.assertSafeToDelete(target.full);
    return target;
  };
}
