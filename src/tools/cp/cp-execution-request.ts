import type { CpFlags } from './cp-flags.js';
import type { CpInput } from './cp-input.js';
import type { CpPlan } from './cp-plan.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** One cp execution request with resolved plan and flags. */
export interface CpExecutionRequest {
  readonly ctx: Ro<RunContext>;
  readonly flags: Ro<CpFlags>;
  readonly input: Ro<CpInput>;
  readonly plan: Ro<CpPlan>;
}
