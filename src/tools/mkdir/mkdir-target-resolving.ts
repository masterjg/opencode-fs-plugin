import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves and authorizes one mkdir target. */
export interface MkdirTargetResolving {
  readonly resolve: (ctx: Ro<RunContext>, requested: string) => Promise<ResolvedTarget>;
}
