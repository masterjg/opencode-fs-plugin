import type { CagedInput } from '../caged/input.js';
import type { NetworkApprovals } from '../network/approvals.js';
import type { NetworkAttempt } from '../network/attempt.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Runs the initial attempt and any approved follow-up rounds. */
export interface AttemptSequence {
  readonly run: (
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    network: Ro<NetworkApprovals>,
  ) => Promise<NetworkAttempt>;
}
