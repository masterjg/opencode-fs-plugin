import type { IO } from '@/core/contracts/io.js';
import type { Approvals as NetworkApprovals } from '../network/approvals.js';
import type { Attempt as NetworkAttempt } from '../network/attempt.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Final attempt, invocation identity, and approval state used for reporting. */
export interface Report {
  readonly attempt: Ro<NetworkAttempt>;
  readonly invocation: { readonly args: readonly string[]; readonly command: string };
  readonly io: Ro<IO>;
  readonly network: Ro<NetworkApprovals>;
}
