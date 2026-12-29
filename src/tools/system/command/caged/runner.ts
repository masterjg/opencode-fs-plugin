import type { CagedPlan } from './plan.js';
import type { ExecOutcome } from '../execution/exec-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Spawns, watches, and collects one caged child process. */
export interface CagedRunner {
  readonly run: (plan: Ro<CagedPlan>) => Promise<ExecOutcome>;
}
