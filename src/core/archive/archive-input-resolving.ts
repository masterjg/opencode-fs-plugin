import type { ArchiveInputRequest } from './archive-input-request.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves an archive path according to create, list, or extract mode. */
export interface ArchiveInputResolving {
  readonly resolve: (
    ctx: Ro<RunContext>,
    request: Ro<ArchiveInputRequest>,
  ) => Promise<ResolvedTarget>;
}
