import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Extracts selected ar members into a destination directory. */
export interface ArArchiveExtracting {
  readonly extract: (
    ctx: Ro<RunContext>,
    members: Ro<readonly ArchiveMember[]>,
    directory?: string,
  ) => Promise<void>;
}
