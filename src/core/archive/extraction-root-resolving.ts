import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves the destination directory used for archive extraction. */
export interface ExtractionRootResolving {
  readonly resolve: (
    ctx: Ro<RunContext>,
    directory?: string,
  ) => Promise<ResolvedTarget>;
}
