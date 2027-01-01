import * as path from 'node:path';
import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { DeniedPathApprover } from '@/tools/system/command/approval/denied-path-approver.js';
import type { ExistingBoundaryResolving } from '@/tools/system/command/surface/existing-boundary-resolving.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/**
 * Requests external-directory approval for denied write paths from one round.
 */
export class ApproveDeniedPaths implements DeniedPathApprover {
  private readonly boundaries: Ro<ExistingBoundaryResolving>;

  /**
   * Creates the approve denied paths instance.
   *
   * @param boundaries The boundaries input.
   */
  public constructor(boundaries: Ro<ExistingBoundaryResolving>) {
    this.boundaries = boundaries;
  }

  /**
   * Handles the approve operation.
   *
   * @param ctx The ctx input.
   * @param network The network input.
   * @param deniedPaths The denied paths input.
   * @returns The resulting value.
   */
  public readonly approve: DeniedPathApprover['approve'] = async (
    ctx,
    network,
    deniedPaths,
  ): Promise<ApprovedPath[]> => {
    const approved: ApprovedPath[] = [];
    await ctx.tasks.eachSequential(deniedPaths, async (candidate: string): Promise<void> => {
      const entry: ApprovedPath | undefined = await this.approveCandidate(
        ctx,
        network,
        candidate,
      );
      if (typeof entry !== 'undefined') {
        approved.push(entry);
      }
    });
    return approved;
  };

  /**
   * Handles the approve candidate operation.
   *
   * @param ctx The ctx input.
   * @param network The network input.
   * @param candidate The candidate input.
   * @returns The resulting value.
   */
  private async approveCandidate(
    ctx: Ro<RunContext>,
    network: Ro<NetworkApprovals>,
    candidate: string,
  ): Promise<ApprovedPath | undefined> {
    const target: ResolvedTarget | undefined = await this.boundaries.resolve(ctx, candidate);
    if (typeof target === 'undefined') {
      return NO_VALUE;
    }
    const stats: Stats | undefined = await ctx.sandbox
      .stat(target.full, candidate)
      .catch((): undefined => NO_VALUE);
    if (typeof stats === 'undefined') {
      return NO_VALUE;
    }
    const boundary: string = stats.isDirectory() ? target.full : path.dirname(target.full);
    const dirTarget: ResolvedTarget = await ctx.sandbox.resolveExisting(boundary, { allowRoot: true });
    if (network.approved.some((entry: Ro<ApprovedPath>): boolean => entry.full === dirTarget.full)) {
      return NO_VALUE;
    }
    try {
      await ctx.permission.assertExternal([{
        boundary: dirTarget.full,
        target: dirTarget,
      }]);
    } catch {
      return NO_VALUE;
    }
    return { full: dirTarget.full };
  }
}
