import type { ArchiveInputRequest } from './archive-input-request.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves and grants access to the archive selected by a tool input. */
export interface ArchiveModeHandling {
  readonly resolveArchive: (
    ctx: Ro<RunContext>,
    input: Ro<ArchiveInputRequest>,
  ) => Promise<ResolvedTarget>;
}
