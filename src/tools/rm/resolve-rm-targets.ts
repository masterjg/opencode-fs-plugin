import { FsError } from '@/core/support/errors/fs-error.js';
import type { FsErrorCode } from '@/core/support/errors/fs-error-code.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { RmTargetResolver } from './rm-target-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const NOT_FOUND: FsErrorCode = 'not-found';

/** Sandbox rm target resolver that tolerates missing paths under force. */
export class RmPathResolver implements RmTargetResolver {
  private readonly missingCode: FsErrorCode = NOT_FOUND;

  public async resolve(
    ctx: Ro<RunContext>,
    requested: string,
    force: boolean,
  ): Promise<ResolvedTarget | undefined> {
    try {
      return await ctx.sandbox.resolveExisting(requested);
    } catch (error: unknown) {
      if (force && error instanceof FsError && error.code === this.missingCode) {
        return NO_VALUE;
      }
      throw error;
    }
  }
}
