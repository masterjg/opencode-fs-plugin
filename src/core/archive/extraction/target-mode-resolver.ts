import type { InputRequest as ArchiveInputRequest } from '@/core/archive/members/input-request.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const CREATE_MODE = 'create';

/**
 * Resolves archive input paths, treating creation as a write target.
 */
export class TargetModeResolver {
  private readonly createMode: string = CREATE_MODE;

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @returns The resulting value.
   */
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
