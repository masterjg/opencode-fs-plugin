import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Lists selected cpio member names as a tool result. */
export interface CpioMemberListing {
  readonly list: (
    archive: string,
    selected: Ro<readonly ArchiveMember[]>,
  ) => ToolResult;
}
