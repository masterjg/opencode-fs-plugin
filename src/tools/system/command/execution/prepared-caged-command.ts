import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Validated command, resolved paths, environment, and cleanup directory.
 */
export interface PreparedCagedCommand extends Omit<CagedInput, 'allowed' | 'input' | 'network' | 'timeoutMs'> {
  readonly network: Ro<NetworkApprovals>;
}
