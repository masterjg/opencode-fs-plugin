import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SedSubstitution } from './sed-substitution.js';

/** Request describing one in-place sed rewrite. */
export interface SedRewriteRequest {
  readonly ctx: Ro<RunContext>;
  readonly quiet: boolean;
  readonly substitutions: Ro<readonly SedSubstitution[]>;
  readonly targets: readonly InputTarget[];
}
