import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Finds discovered external write paths not yet approved for this call.
 */
export interface UnapprovedPathFinder {
  readonly find: (
    ctx: Ro<RunContext>,
    network: Ro<NetworkApprovals>,
    outcome: Ro<ExecOutcome>,
  ) => string[];
}
