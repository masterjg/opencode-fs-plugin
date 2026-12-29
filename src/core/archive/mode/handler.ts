
import type { InputRequest as ArchiveInputRequest } from '../members/input-request.js';

import { PathPermissionGranter as ArchivePathPermissionGranter } from '../checks/path-permission-granter.js';
import { TargetModeResolver as ArchiveTargetModeResolver } from '../extraction/target-mode-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';

import { NameFilterSelector } from '../members/name-filter-selector.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from '../members/runtime-archive-file-reader.js';

/** Shared archive mode handler services for reading, selection, and results. */
export abstract class Handler {
  protected readonly files: RuntimeArchiveFileReader = new RuntimeArchiveFileReader();

  protected readonly grants: ArchivePathPermissionGranter = new ArchivePathPermissionGranter();

  protected readonly inputs: ArchiveTargetModeResolver = new ArchiveTargetModeResolver();

  protected readonly results: BufferResultFactory = new BufferResultFactory();

  protected readonly selector: NameFilterSelector = new NameFilterSelector();

  public async resolveArchive(
    ctx: Ro<RunContext>,
    input: Ro<ArchiveInputRequest>,
  ): Promise<ResolvedTarget> {
    const archive: ResolvedTarget = await this.inputs.resolve(ctx, input);
    await this.grants.grant(ctx, archive);
    return archive;
  }
}
