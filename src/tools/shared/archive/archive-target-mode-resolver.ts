import type { ArchiveInputRequest } from './archive-input-request.js';
import type { ArchiveInputResolving } from './archive-input-resolving.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const CREATE_MODE = 'create';

/** Resolves archive input paths, treating creation as a write target. */
export class ArchiveTargetModeResolver implements ArchiveInputResolving {
  private readonly createMode: string = CREATE_MODE;

  public async resolve(
    ctx: Ro<RunContext>,
    request: Ro<ArchiveInputRequest>,
  ): Promise<ResolvedTarget> {
    if (request.mode === this.createMode) {
      return await ctx.sandbox.resolveForWrite(request.archive);
    }
    return await ctx.sandbox.resolveFollow(request.archive);
  }
}
