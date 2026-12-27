import type { AbortWatch } from './abort-watch.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Registers an abort callback tied to one command run signal. */
export interface AbortWatchFactory {
  readonly watch: (ctx: Ro<RunContext>, onAbort: () => void) => AbortWatch;
}
