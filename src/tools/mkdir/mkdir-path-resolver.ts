import type { MkdirTargetResolving } from './mkdir-target-resolving.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const DIRECTORY = 'directory';

/** Symlink-aware mkdir target resolver that asserts permission entries. */
export class MkdirPathResolver implements MkdirTargetResolving {
  private readonly kind = DIRECTORY;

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
