import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

import type { SandboxResolveOptions } from '@/core/sandbox/sandbox-resolve-options.js';

/** Resolves existing find targets and rejects unsafe deletion paths. */
export class SafeFindTargetResolver {
  private readonly options: Ro<SandboxResolveOptions> = {};

  /** Resolves one target and asserts it is safe to delete. */
  public readonly resolve: (ctx: Ro<RunContext>, requested: string) => Promise<ResolvedTarget> = async (
    ctx: Ro<RunContext>,
    requested: string,
  ): Promise<ResolvedTarget> => {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, this.options);
    ctx.sandbox.assertSafeToDelete(target.full);
    return target;
  };
}
