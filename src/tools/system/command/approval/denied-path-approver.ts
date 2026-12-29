import type { ApprovedPath } from './approved-path.js';
import type { Approvals as NetworkApprovals } from '../network/approvals.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Requests external-directory approval for denied write paths. */
export interface DeniedPathApprover {
  readonly approve: (
    ctx: Ro<RunContext>,
    network: Ro<NetworkApprovals>,
    deniedPaths: readonly string[],
  ) => Promise<ApprovedPath[]>;
}
