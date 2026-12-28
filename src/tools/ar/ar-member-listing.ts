import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Lists ar member names as a tool result. */
export interface ArMemberListing {
  readonly list: (members: Ro<readonly ArchiveMember[]>) => ToolResult;
}
