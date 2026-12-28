import type { ArchiveFileReading } from './archive-file-reading.js';
import type { ArchiveInputRequest } from './archive-input-request.js';
import type { ArchiveInputResolving } from './archive-input-resolving.js';
import type { ArchiveModeHandling } from './archive-mode-handling.js';
import type { ArchivePathGranting } from './archive-path-granting.js';
import { ArchivePathPermissionGranter } from './grant-archive-path.js';
import { ArchiveTargetModeResolver } from './resolve-archive-input.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { NamedMemberSelecting } from './named-member-selecting.js';
import { NameFilterSelector } from './select-named.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from './read-archive-file.js';

/** Shared archive mode handler services for reading, selection, and results. */
export abstract class ArchiveModeHandler implements ArchiveModeHandling {
  protected readonly files: Ro<ArchiveFileReading> = new RuntimeArchiveFileReader();

  protected readonly grants: Ro<ArchivePathGranting> = new ArchivePathPermissionGranter();

  protected readonly inputs: Ro<ArchiveInputResolving> = new ArchiveTargetModeResolver();

  protected readonly results: Ro<ResultFactory> = new BufferResultFactory();

  protected readonly selector: Ro<NamedMemberSelecting> = new NameFilterSelector();

  public async resolveArchive(
    ctx: Ro<RunContext>,
    input: Ro<ArchiveInputRequest>,
  ): Promise<ResolvedTarget> {
    const archive: ResolvedTarget = await this.inputs.resolve(ctx, input);
    await this.grants.grant(ctx, archive);
    return archive;
  }
}
