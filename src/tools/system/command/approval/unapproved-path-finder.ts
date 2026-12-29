import type { ExecOutcome } from '../execution/exec-outcome.js';
import type { Approvals as NetworkApprovals } from '../network/approvals.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Finds discovered external write paths not yet approved for this call. */
export interface UnapprovedPathFinder {
  readonly find: (
    ctx: Ro<RunContext>,
    network: Ro<NetworkApprovals>,
    outcome: Ro<ExecOutcome>,
  ) => string[];
}
