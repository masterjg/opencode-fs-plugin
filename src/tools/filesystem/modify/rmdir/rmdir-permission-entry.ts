import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Builds permission entries for rmdir directory removals.
 */
export class RmdirPermissionEntry {
  /**
   * Builds the permission entry for one resolved directory target.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @returns The resulting value.
   */
  public static for(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): PermissionEntry {
    return {
      boundary: target.full,
      resource: ctx.sandbox.resource(target.full),
      target,
    };
  }
}
