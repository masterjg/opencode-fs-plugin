import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Lists ar member names with a member count metadata field.
 */
export class MemberLister {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Handles the list operation.
   *
   * @param members The members input.
   * @returns The resulting value.
   */
  public list(members: Ro<readonly ArchiveMember[]>): ToolResult {
    const lines: string[] = members.map((member: Ro<ArchiveMember>): string => `${member.name}\n`);
    return this.results.text(lines.join(''), { members: lines.length });
  }
}
