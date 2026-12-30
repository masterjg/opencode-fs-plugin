import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { Mode as NetworkMode } from '@/tools/system/command/network/mode.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Outcome of one proxied or networking-disabled command attempt.
 */
export interface Attempt {
  readonly mode: NetworkMode;
  readonly outcome: Ro<ExecOutcome>;
  readonly reason?: string;
}
