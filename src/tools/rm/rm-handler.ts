import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { RmDirectoryRemover } from './remove-rm-tree.js';
import type { RmInput } from './rm-input.js';
import type { RmOutcome } from './rm-outcome.js';
import type { RmPathRemover } from './rm-path-remover.js';
import { RmPathResolver } from './resolve-rm-targets.js';
import type { RmTargetResolver } from './rm-target-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SingleRmRemover } from './remove-rm-path.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handler implementing the `rm` tool. */
export class RmHandler implements ToolHandler<RmInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  private static report(lines: readonly string[], verbose: boolean = true): string {
    return verbose ? lines.join('\n') : '';
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<RmInput>): Promise<ToolResult> {
    const resolver: RmTargetResolver = new RmPathResolver();
    const remover: RmPathRemover = new SingleRmRemover(
      resolver,
      new RmDirectoryRemover(ctx.runtime),
    );
    const removed: string[] = [];
    const warnings: string[] = [];
    await ctx.tasks.eachSequential(input.paths, async (requested: string): Promise<void> => {
      const outcome: RmOutcome = await remover.removeOne(
        ctx,
        input,
        requested,
      );
      removed.push(...outcome.removed);
      warnings.push(...outcome.warnings);
    });
    return this.results.text(RmHandler.report(warnings, input.verbose), { removed });
  }
}
