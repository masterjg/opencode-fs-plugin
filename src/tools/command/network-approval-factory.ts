import type { NetworkApprovals } from './network-approvals.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Creates mutable network and external path approvals for one run. */
export interface NetworkApprovalFactory {
  readonly create: (ctx: Ro<RunContext>) => NetworkApprovals;
}
