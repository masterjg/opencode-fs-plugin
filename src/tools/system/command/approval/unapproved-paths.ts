import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { DiscoverExternalPaths } from '@/tools/system/command/approval/discover-external-paths.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { UnapprovedPathFinder } from '@/tools/system/command/approval/unapproved-path-finder.js';

/**
 * Filters discovered external write paths to those without prior approval.
 */
export class UnapprovedPaths implements UnapprovedPathFinder {
  private readonly discovery: DiscoverExternalPaths;

  /**
   * Creates the unapproved paths instance.
   *
   * @param discovery The discovery input.
   */
  public constructor(discovery: DiscoverExternalPaths) {
    this.discovery = discovery;
  }

  /**
   * Finds the configured value.
   *
   * @param ctx The ctx input.
   * @param network The network input.
   * @param outcome The outcome input.
   * @returns The resulting value.
   */
  public find(
    ctx: Ro<RunContext>,
    network: Ro<NetworkApprovals>,
    outcome: Ro<ExecOutcome>,
  ): string[] {
    return this.discovery.discover(ctx, outcome).filter(
      (candidate: string): boolean => !network.approved.some(
        (entry: Ro<ApprovedPath>): boolean => entry.full === candidate,
      ),
    );
  }
}
