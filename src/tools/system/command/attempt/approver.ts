import type { CagedInput } from '../caged/input.js';
import type { NetworkApprovals } from '../network/approvals.js';
import type { NetworkAttempt } from '../network/attempt.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Runs bounded follow-up attempts after approving denied write paths. */
export interface AttemptApprover {
  readonly approve: (
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    network: Ro<NetworkApprovals>,
    attempt: Ro<NetworkAttempt>,
    round: number,
  ) => Promise<NetworkAttempt>;
}
