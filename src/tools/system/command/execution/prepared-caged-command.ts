import type { Input as CagedInput } from '../caged/input.js';
import type { Approvals as NetworkApprovals } from '../network/approvals.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Validated command, resolved paths, environment, and cleanup directory. */
export interface PreparedCagedCommand extends Omit<CagedInput, 'allowed' | 'input' | 'network' | 'timeoutMs'> {
  readonly network: Ro<NetworkApprovals>;
}
