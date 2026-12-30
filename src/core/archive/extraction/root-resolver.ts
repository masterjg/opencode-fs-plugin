
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const CURRENT_DIRECTORY = '.';

/**
 * Resolves archive extraction roots through the sandbox write resolver.
 */
export class RootResolver {
  private readonly defaultDirectory: string = CURRENT_DIRECTORY;

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param directory The directory input.
   * @returns The resulting value.
   */
  public async resolve(
    ctx: Ro<RunContext>,
    directory?: string,
  ): Promise<ResolvedTarget> {
    return await ctx.sandbox.resolveForWrite(directory ?? this.defaultDirectory);
  }
}
