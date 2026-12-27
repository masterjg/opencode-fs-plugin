import type { CagedPlan } from './caged-plan.js';
import type { ExecOutcome } from './exec-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Spawns, watches, and collects one caged child process. */
export interface CagedRunner {
  readonly run: (plan: Ro<CagedPlan>) => Promise<ExecOutcome>;
}
