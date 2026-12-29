import type { ExecOutcome } from '../execution/exec-outcome.js';
import type { Mode as NetworkMode } from './mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Outcome of one proxied or networking-disabled command attempt. */
export interface Attempt {
  readonly mode: NetworkMode;
  readonly outcome: Ro<ExecOutcome>;
  readonly reason?: string;
}
