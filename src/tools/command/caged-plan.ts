import type { CagedInput } from './caged-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Run context and caged input used to execute one child attempt. */
export interface CagedPlan {
  readonly ctx: Ro<RunContext>;
  readonly input: CagedInput;
}
