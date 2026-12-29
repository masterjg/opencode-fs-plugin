import type { Flags as CpFlags } from './flags.js';
import type { Input as CpInput } from './input.js';
import type { Plan as CpPlan } from './plan/plan.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** One cp execution request with resolved plan and flags. */
export interface ExecutionRequest {
  readonly ctx: Ro<RunContext>;
  readonly flags: Ro<CpFlags>;
  readonly input: Ro<CpInput>;
  readonly plan: Ro<CpPlan>;
}
