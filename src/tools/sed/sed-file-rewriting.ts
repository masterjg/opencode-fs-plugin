import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SedSubstitution } from './sed-command.js';

/** Rewrites resolved files in place with parsed sed substitutions. */
export interface SedFileRewriter {
  readonly rewrite: (
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    substitutions: Ro<readonly SedSubstitution[]>,
    quiet: boolean,
  ) => Promise<void>;
}
