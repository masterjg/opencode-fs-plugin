import type { CpFlags } from './cp-flags.js';
import type { CpInput } from './cp-input.js';
import type { CpPlan } from './cp-plan.js';
import type { CpSource } from './cp-source.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Builds cp flags and destination/source copy plans. */
export interface CpPlanner {
  readonly build: (
    ctx: Ro<RunContext>,
    input: Ro<CpInput>,
    sources: readonly CpSource[],
  ) => Promise<CpPlan>;
  readonly flags: (input: Ro<CpInput>) => CpFlags;
}
