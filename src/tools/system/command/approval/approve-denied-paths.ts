import * as path from 'node:path';
import { AbortPromise } from '@/core/runtime/abort/abort-promise.js';
import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { DeniedPathApprover } from '@/tools/system/command/approval/denied-path-approver.js';
import type { ExistingBoundaryResolving } from '@/tools/system/command/surface/existing-boundary-resolving.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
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
   * Asserts external approval, waiting for the answer without a timer so
   * unanswered asks stay stopped until answered or interrupted through
   * the call signal.
   *
   * @param ctx The ctx input.
   * @param entries The entries input.
   */
  private static async assertUnbounded(
    ctx: Ro<RunContext>,
    entries: readonly Ro<PermissionEntry>[],
  ): Promise<void> {
    /**
     * Asserts the external permission entries through the gate.
     */
    const assertEntries = async (): Promise<void> => {
      await ctx.permission.assertExternal(entries);
    };
    const assertion: Promise<void> = typeof ctx.pendingAsks === 'undefined'
      ? assertEntries()
      : ctx.pendingAsks.run(assertEntries);
    const aborted: Promise<never> = AbortPromise.wait(ctx.signal).then((): never => {
      throw new Error('approval aborted');
    });
    await Promise.race([
      assertion,
      aborted,
    ]);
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
        approved,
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
   * @param roundApproved The round approved input.
   * @returns The resulting value.
   */
  private async approveCandidate(
    ctx: Ro<RunContext>,
    network: Ro<NetworkApprovals>,
    candidate: string,
    roundApproved: readonly ApprovedPath[],
  ): Promise<ApprovedPath | undefined> {
    const dirTarget: ResolvedTarget | undefined = await this.boundaryTarget(ctx, candidate);
    if (typeof dirTarget === 'undefined') {
      return NO_VALUE;
    }
    const alreadyApproved: boolean = [...network.approved, ...roundApproved].some(
      (entry: Ro<ApprovedPath>): boolean => entry.full === dirTarget.full,
    );
    if (alreadyApproved) {
      return NO_VALUE;
    }
    try {
      await ApproveDeniedPaths.assertUnbounded(ctx, [{
        boundary: dirTarget.full,
        target: dirTarget,
      }]);
    } catch {
      return NO_VALUE;
    }
    return { full: dirTarget.full };
  }

  /**
   * Handles the boundary target operation.
   *
   * @param ctx The ctx input.
   * @param candidate The candidate input.
   * @returns The resulting value.
   */
  private async boundaryTarget(
    ctx: Ro<RunContext>,
    candidate: string,
  ): Promise<ResolvedTarget | undefined> {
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
    return await ctx.sandbox.resolveExisting(boundary, { allowRoot: true });
  }
}
