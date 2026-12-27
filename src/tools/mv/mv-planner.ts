import type { MvPlan } from './mv-plan.js';
import type { MvSource } from './mv-source.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Collects mv sources and builds validated move plans. */
export interface MvPlanner {
  readonly collect: (
    ctx: Ro<RunContext>,
    requestedSources: readonly string[],
  ) => Promise<MvSource[]>;
  readonly plan: (
    ctx: Ro<RunContext>,
    sources: Ro<readonly MvSource[]>,
    destination: string,
  ) => Promise<MvPlan>;
}
