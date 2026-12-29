import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Finds the nearest existing non-root ancestor target for a denied path. */
export interface ExistingBoundaryResolving {
  readonly resolve: (ctx: Ro<RunContext>, candidate: string) => Promise<ResolvedTarget | undefined>;
}
