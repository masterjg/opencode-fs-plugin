import type * as tar from 'tar-stream';
import type { ArchiveResultBuilding } from '@/tools/shared/archive/archive-result-building.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TarEntryIterator } from './tar-entry-iterator.js';
import type { TarEntryWalking } from './tar-entry-walking.js';
import type { TarMemberListing } from './tar-member-listing.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { WorkspaceArchiveResultBuilder } from '@/tools/shared/archive/workspace-archive-result-builder.js';

/** Lists tar archive members after iterating every entry. */
export class TarMemberLister implements TarMemberListing {
  private readonly entries: Ro<TarEntryWalking> = new TarEntryIterator();

  private readonly results: Ro<ArchiveResultBuilding> = new WorkspaceArchiveResultBuilder();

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
