import type { ChownInput } from './chown-input.js';
import type { ChownOutcome } from './chown-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Applies one validated chown request. */
export interface ChownService {
  readonly apply: (ctx: Ro<RunContext>, input: Ro<ChownInput>) => Promise<ChownOutcome>;
}
