import type { RmdirInput } from './rmdir-input.js';
import type { RmdirOutcome } from './rmdir-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Removes one rmdir target and optionally its empty parents. */
export interface RmdirRemover {
  readonly removeOne: (
    ctx: Ro<RunContext>,
    input: Ro<RmdirInput>,
    requested: string,
  ) => Promise<RmdirOutcome>;
}
