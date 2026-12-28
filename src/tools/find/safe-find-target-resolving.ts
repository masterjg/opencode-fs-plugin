import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves a find action target after sandbox safety checks. */
export interface SafeFindTargetResolving {
  readonly resolve: (ctx: Ro<RunContext>, requested: string) => Promise<ResolvedTarget>;
}
