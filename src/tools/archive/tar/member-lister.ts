import type * as tar from 'tar-stream';
import type { Buf } from '@/core/readonly/buf.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { EntryIterator as TarEntryIterator } from '@/tools/archive/tar/entry-iterator.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { WorkspaceArchiveResultBuilder } from '@/core/archive/shared/workspace-archive-result-builder.js';

/**
 * Lists tar archive members after iterating every entry.
 */
export class MemberLister {
  private readonly entries: TarEntryIterator = new TarEntryIterator();

  private readonly results: WorkspaceArchiveResultBuilder = new WorkspaceArchiveResultBuilder();

  /**
   * Handles the list operation.
   *
   * @param ctx The ctx input.
   * @param archive The archive input.
   * @param buffer The buffer input.
   * @returns The resulting value.
   */
  public async list(
    ctx: Ro<RunContext>,
    archive: string,
    buffer: Buf,
  ): Promise<ToolResult> {
    const names: string[] = [];
    await this.entries.walk(ctx, buffer, (header: Ro<tar.Header>): void => {
      names.push(header.name);
    });
    return this.results.build(
      archive,
      names,
      true,
    );
  }
}
