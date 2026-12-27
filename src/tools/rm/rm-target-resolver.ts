import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves one rm path, optionally tolerating missing targets. */
export interface RmTargetResolver {
  readonly resolve: (
    ctx: Ro<RunContext>,
    requested: string,
    force: boolean,
  ) => Promise<ResolvedTarget | undefined>;
}
