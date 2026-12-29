import type { Input as CagedInput } from './input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Run context and caged input used to execute one child attempt. */
export interface Plan {
  readonly ctx: Ro<RunContext>;
  readonly input: CagedInput;
}
