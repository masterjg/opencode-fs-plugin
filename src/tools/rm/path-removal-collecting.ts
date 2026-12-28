import type { RemovalOutcome } from './removal-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Runs sequential path removals and aggregates their outcomes. */
export interface PathRemovalCollecting {
  readonly collect: (
    ctx: Ro<RunContext>,
    paths: readonly string[],
    remove: (requested: string) => Promise<RemovalOutcome>,
  ) => Promise<RemovalOutcome>;
}
