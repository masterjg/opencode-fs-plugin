/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import type * as yauzl from 'yauzl';
import type { ArchiveResultBuilding } from '@/tools/shared/archive/archive-result.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { WorkspaceArchiveResultBuilder } from '@/tools/shared/archive/archive-result-builder.js';
import type { ZipMemberListing } from './zip-member-listing.js';

/** Lists ZIP archive member names with abort checks. */
export class ZipMemberLister implements ZipMemberListing {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly results: Ro<ArchiveResultBuilding> = new WorkspaceArchiveResultBuilder();

  public list(
    ctx: Ro<RunContext>,
    archive: string,
    entries: readonly yauzl.Entry[],
  ): ToolResult {
    const names: string[] = [];
    for (const entry of entries) {
      this.abort.check(ctx.signal);
      names.push(entry.fileName);
    }
    return this.results.build(
      archive,
      names,
      true,
    );
  }
}
