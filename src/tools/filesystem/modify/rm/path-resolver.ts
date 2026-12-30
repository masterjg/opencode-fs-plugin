import { FsError } from '@/core/errors/fs-error.js';
import type { FsErrorCode } from '@/core/errors/fs-error-code.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const NOT_FOUND: FsErrorCode = 'not-found';

/**
 * Sandbox rm target resolver that tolerates missing paths under force.
 */
export class PathResolver {
  private readonly missingCode: FsErrorCode = NOT_FOUND;

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @param force The force input.
   * @returns The resulting value.
   */
  public async resolve(
    ctx: Ro<RunContext>,
    requested: string,
    force: boolean,
  ): Promise<ResolvedTarget | undefined> {
    try {
      return await ctx.sandbox.resolveExisting(requested);
    } catch (error: unknown) {
      if (force && FsError.is(error) && error.code === this.missingCode) {
        return NO_VALUE;
      }
      throw error;
    }
  }
}
