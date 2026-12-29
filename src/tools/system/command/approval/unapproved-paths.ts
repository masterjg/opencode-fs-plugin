import type { ApprovedPath } from './approved-path.js';
import type { DiscoverExternalPaths } from './discover-external-paths.js';
import type { ExecOutcome } from '../execution/exec-outcome.js';
import type { Approvals as NetworkApprovals } from '../network/approvals.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { UnapprovedPathFinder } from './unapproved-path-finder.js';

/** Filters discovered external write paths to those without prior approval. */
export class UnapprovedPaths implements UnapprovedPathFinder {
  private readonly discovery: DiscoverExternalPaths;

  public constructor(discovery: DiscoverExternalPaths) {
    this.discovery = discovery;
  }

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
