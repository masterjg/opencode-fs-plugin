import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Lists cpio member names with archive and count metadata.
 */
export class Lister {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Handles the list operation.
   *
   * @param archive The archive input.
   * @param selected The selected input.
   * @returns The resulting value.
   */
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
