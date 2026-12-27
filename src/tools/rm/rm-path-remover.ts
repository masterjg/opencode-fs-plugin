import type { RmInput } from './rm-input.js';
import type { RmOutcome } from './rm-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Removes one rm path after resolving and authorizing it. */
export interface RmPathRemover {
  readonly removeOne: (
    ctx: Ro<RunContext>,
    input: Ro<RmInput>,
    requested: string,
  ) => Promise<RmOutcome>;
}
