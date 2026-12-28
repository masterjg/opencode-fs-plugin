import type { FindTargetResolving } from './find-target-resolving.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { ResolveOptions } from '@/core/sandbox/resolve-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves existing find targets and rejects unsafe deletion paths. */
export class SafeFindTargetResolver implements FindTargetResolving {
  private readonly options: Ro<ResolveOptions> = {};

  /** Resolves one target and asserts it is safe to delete. */
  public readonly resolve: FindTargetResolving['resolve'] = async (
    ctx: Ro<RunContext>,
    requested: string,
  ): Promise<ResolvedTarget> => {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, this.options);
    ctx.sandbox.assertSafeToDelete(target.full);
    return target;
  };
}
