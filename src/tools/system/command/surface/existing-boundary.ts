import * as path from 'node:path';
import type { ExistingBoundaryResolving } from '@/tools/system/command/surface/existing-boundary-resolving.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Finds the nearest existing non-root ancestor for a denied path.
 */
export class ExistingBoundary implements ExistingBoundaryResolving {
  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param candidate The candidate input.
   * @returns The resulting value.
   */
  public async resolve(ctx: Ro<RunContext>, candidate: string): Promise<ResolvedTarget | undefined> {
    return await this.resolveFrom(
      ctx,
      candidate,
      candidate,
    );
  }

  /**
   * Resolves the from.
   *
   * @param ctx The ctx input.
   * @param candidate The candidate input.
   * @param current The current input.
   * @returns The resulting value.
   */
  private async resolveFrom(
    ctx: Ro<RunContext>,
    candidate: string,
    current: string,
  ): Promise<ResolvedTarget | undefined> {
    const target: ResolvedTarget | undefined = await ctx.sandbox
      .resolveExisting(current, { allowRoot: true })
      .catch((): undefined => NO_VALUE);
    if (typeof target !== 'undefined') {
      return target.full === path.parse(target.full).root ? NO_VALUE : target;
    }
    return await this.resolveFrom(
      ctx,
      candidate,
      path.dirname(current),
    );
  }
}
