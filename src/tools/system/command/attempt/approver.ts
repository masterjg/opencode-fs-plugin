import type { Input as CagedInput } from '../caged/input.js';
import type { Approvals as NetworkApprovals } from '../network/approvals.js';
import type { Attempt as NetworkAttempt } from '../network/attempt.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Runs bounded follow-up attempts after approving denied write paths. */
export interface Approver {
  readonly approve: (
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    network: Ro<NetworkApprovals>,
    attempt: Ro<NetworkAttempt>,
    round: number,
  ) => Promise<NetworkAttempt>;
}
