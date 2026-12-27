import type { ExtractionRootResolving } from './extraction-root-resolving.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const CURRENT_DIRECTORY = '.';

/** Resolves archive extraction roots through the sandbox write resolver. */
export class ArchiveExtractionRootResolver implements ExtractionRootResolving {
  private readonly defaultDirectory: string = CURRENT_DIRECTORY;

  public async resolve(
    ctx: Ro<RunContext>,
    directory?: string,
  ): Promise<ResolvedTarget> {
    return await ctx.sandbox.resolveForWrite(directory ?? this.defaultDirectory);
  }
}
