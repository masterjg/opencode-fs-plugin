import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from './source-member.js';

/** Asserts permissions for all archive source members and the output archive. */
export interface ArchiveSourcePermissionChecking {
  readonly check: (
    ctx: Ro<RunContext>,
    members: Ro<readonly SourceMember[]>,
    archive: Ro<ResolvedTarget>,
  ) => Promise<void>;
}
