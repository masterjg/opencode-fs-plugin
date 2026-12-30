import type { IO } from '@/core/contracts/io.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Final attempt, invocation identity, and approval state used for reporting.
 */
export interface Report {
  readonly attempt: Ro<NetworkAttempt>;
  readonly invocation: { readonly args: readonly string[]; readonly command: string };
  readonly io: Ro<IO>;
  readonly network: Ro<NetworkApprovals>;
}
