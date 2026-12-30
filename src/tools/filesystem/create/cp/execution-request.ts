import type { Flags as CpFlags } from '@/tools/filesystem/create/cp/flags.js';
import type { Input as CpInput } from '@/tools/filesystem/create/cp/input.js';
import type { Plan as CpPlan } from '@/tools/filesystem/create/cp/plan/plan.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * One cp execution request with resolved plan and flags.
 */
export interface ExecutionRequest {
  readonly ctx: Ro<RunContext>;
  readonly flags: Ro<CpFlags>;
  readonly input: Ro<CpInput>;
  readonly plan: Ro<CpPlan>;
}
