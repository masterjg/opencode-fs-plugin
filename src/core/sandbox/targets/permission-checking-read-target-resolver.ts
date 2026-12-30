import { CollectionSizes } from '@/core/collection-sizes.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ReadTargetResolver } from '@/core/sandbox/targets/read-target-resolver.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Resolves read targets through the sandbox and asserts permission entries.
 */
export class PermissionCheckingReadTargetResolver implements ReadTargetResolver {
  private readonly follow: boolean;

  /**
   * Creates a resolver that can keep or follow final symlinks.
   *
   * @param follow The follow input.
   */
  public constructor(follow: boolean = true) {
    this.follow = follow;
  }

  /**
   * Handles the permission entries operation.
   *
   * @param targets The targets input.
   * @returns The resulting value.
   */
  private static permissionEntries(targets: readonly InputTarget[]): PermissionEntry[] {
    const entries: PermissionEntry[] = [];
    for (const input of targets) {
      entries.push({
        boundary: input.target.full,
        target: input.target,
      });
    }
    return entries;
  }

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param paths The paths input.
   * @returns The resulting value.
   */
  public async resolve(
    ctx: Ro<RunContext>,
    paths: readonly string[],
  ): Promise<InputTarget[]> {
    const targets: InputTarget[] = await ctx.tasks.map({
      items: paths,

      /**
       * Handles the mapper operation.
       *
       * @param requested The requested input.
       * @returns The resulting value.
       */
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
    if (targets.length > CollectionSizes.empty) {
      await ctx.permission.assert(
        PermissionCheckingReadTargetResolver.permissionEntries(targets),
      );
    }
    return targets;
  }
}
