import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Runs the initial attempt and any approved follow-up rounds.
 */
export interface Sequence {
  readonly run: (
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    network: Ro<NetworkApprovals>,
  ) => Promise<NetworkAttempt>;
}
