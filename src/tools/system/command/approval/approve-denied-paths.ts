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
import { TimeUnits } from '@/core/time-units.js';

const APPROVAL_TIMEOUT_MS = TimeUnits.millisecondsPerMinute;

/**
 * Requests external-directory approval for denied write paths from one round.
 */
export class ApproveDeniedPaths implements DeniedPathApprover {
  private readonly approvalTimeoutMs: number;

  private readonly boundaries: Ro<ExistingBoundaryResolving>;

  /**
   * Creates the approve denied paths instance.
   *
   * @param boundaries The boundaries input.
   * @param approvalTimeoutMs The approval timeout ms input.
   */
  public constructor(
    boundaries: Ro<ExistingBoundaryResolving>,
    approvalTimeoutMs: number = APPROVAL_TIMEOUT_MS,
  ) {
    this.approvalTimeoutMs = approvalTimeoutMs;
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
      await this.withApprovalTimeout(ctx, [{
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

  /**
   * Asserts external approval, rejecting when it does not settle within the
   * approval timeout so unanswered asks cannot stall the command.
   *
   * @param ctx The ctx input.
   * @param entries The entries input.
   */
  private async withApprovalTimeout(
    ctx: Ro<RunContext>,
    entries: readonly Ro<PermissionEntry>[],
  ): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const timeout: Promise<void> = new Promise<void>((resolve: () => void): void => {
      timer = ctx.runtime.setTimeout(resolve, this.approvalTimeoutMs);
    });
    const timedOut: Promise<never> = timeout.then((): never => {
      throw new Error('approval timed out');
    });
    const aborted: Promise<never> = AbortPromise.wait(ctx.signal).then((): never => {
      throw new Error('approval timed out');
    });
    try {
      await Promise.race([
        ctx.permission.assertExternal(entries),
        timedOut,
        aborted,
      ]);
    } finally {
      ctx.runtime.clearTimeout(timer);
    }
  }
}
