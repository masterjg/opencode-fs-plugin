import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Substitution as SedSubstitution } from '@/tools/text/transform/sed/substitution.js';

/**
 * Request describing one in-place sed rewrite.
 */
export interface RewriteRequest {
  readonly ctx: Ro<RunContext>;
  readonly quiet: boolean;
  readonly substitutions: Ro<readonly SedSubstitution[]>;
  readonly targets: readonly InputTarget[];
}
