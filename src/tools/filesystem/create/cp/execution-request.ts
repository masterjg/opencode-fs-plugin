import type { CpFlags } from './flags.js';
import type { CpInput } from './input.js';
import type { CpPlan } from './plan/plan.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** One cp execution request with resolved plan and flags. */
export interface CpExecutionRequest {
  readonly ctx: Ro<RunContext>;
  readonly flags: Ro<CpFlags>;
  readonly input: Ro<CpInput>;
  readonly plan: Ro<CpPlan>;
}
