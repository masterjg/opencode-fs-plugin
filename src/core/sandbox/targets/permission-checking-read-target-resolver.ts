import { Digits } from '@/core/support/numbers/digits.js';
import type { InputTarget } from './input-target.js';
import type { Entry as PermissionEntry } from '../../permissions/entry.js';
import type { ReadTargetResolver } from './read-target-resolver.js';
import type { ResolvedTarget } from './resolved-target.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { RunContext } from '../../contracts/run-context.js';

/** Resolves read targets through the sandbox and asserts permission entries. */
export class PermissionCheckingReadTargetResolver implements ReadTargetResolver {
  private readonly follow: boolean;

  private readonly zero: number = Digits.zero;

  /** Creates a resolver that can keep or follow final symlinks. */
  public constructor(follow: boolean = true) {
    this.follow = follow;
  }

  public async resolve(
    ctx: Ro<RunContext>,
    paths: readonly string[],
  ): Promise<InputTarget[]> {
    const targets: InputTarget[] = await ctx.tasks.map({
      items: paths,
      mapper: async (requested: string): Promise<InputTarget> => {
        const target: ResolvedTarget = this.follow
          ? await ctx.sandbox.resolveFollow(requested)
          : await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
        return {
          full: target.full,
          requested,
          target,
        };
      },
      signal: ctx.signal,
    });
    if (targets.length > this.zero) {
      const entries: PermissionEntry[] = targets.map(
        (input: Ro<InputTarget>): PermissionEntry => ({
          boundary: input.target.full,
          target: input.target,
        }),
      );
      await ctx.permission.assert(entries);
    }
    return targets;
  }
}
