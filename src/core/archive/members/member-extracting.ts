import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Extracts selected archive members into a destination directory. */
export interface MemberExtracting {
  readonly extract: (
    ctx: Ro<RunContext>,
    members: Ro<readonly ArchiveMember[]>,
    directory?: string,
  ) => Promise<void>;
}
