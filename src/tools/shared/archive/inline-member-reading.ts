import type { ArchiveInlineMember } from './archive-inline-member.js';
import type { InlineMemberRequest } from './inline-member-request.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Reads and validates one inline or stdin archive member. */
export interface InlineMemberReading {
  readonly read: (
    ctx: Ro<RunContext>,
    request: Ro<InlineMemberRequest>,
  ) => Promise<ArchiveInlineMember>;
}
