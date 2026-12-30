import type { Plan as CagedPlan } from '@/tools/system/command/caged/plan.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Spawns, watches, and collects one caged child process.
 */
export interface Runner {
  readonly run: (plan: Ro<CagedPlan>) => Promise<ExecOutcome>;
}
