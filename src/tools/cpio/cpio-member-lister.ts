import type { ArchiveMember } from '@/core/archive/archive-member.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CpioMemberListing } from './cpio-member-listing.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Lists cpio member names with archive and count metadata. */
export class CpioMemberLister implements CpioMemberListing {
  private readonly results: Ro<ResultFactory> = new BufferResultFactory();

  public list(
    archive: string,
    selected: Ro<readonly ArchiveMember[]>,
  ): ToolResult {
    const names: string[] = selected.map((entry: Ro<ArchiveMember>): string => entry.name);
    return this.results.text(`${names.join('\n')}\n`, {
      archive,
      members: names.length,
    });
  }
}
