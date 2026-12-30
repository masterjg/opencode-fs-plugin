import type * as yauzl from 'yauzl';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { WorkspaceArchiveResultBuilder } from '@/core/archive/shared/workspace-archive-result-builder.js';

/**
 * Lists ZIP archive member names with abort checks.
 */
export class MemberLister {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly results: WorkspaceArchiveResultBuilder = new WorkspaceArchiveResultBuilder();

  /**
   * Handles the list operation.
   *
   * @param ctx The ctx input.
   * @param archive The archive input.
   * @param entries The entries input.
   * @returns The resulting value.
   */
  public list(
    ctx: Ro<RunContext>,
    archive: string,
    entries: readonly Ro<yauzl.Entry>[],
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
