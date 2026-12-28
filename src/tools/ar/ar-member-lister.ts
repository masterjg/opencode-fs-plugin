import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { ArMemberListing } from './ar-member-listing.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Lists ar member names with a member count metadata field. */
export class ArMemberLister implements ArMemberListing {
  private readonly results: Ro<ResultFactory> = new BufferResultFactory();

  public list(members: Ro<readonly ArchiveMember[]>): ToolResult {
    const lines: string[] = members.map((member: Ro<ArchiveMember>): string => `${member.name}\n`);
    return this.results.text(lines.join(''), { members: lines.length });
  }
}
