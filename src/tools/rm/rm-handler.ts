import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { PathRemovalCollecting } from './path-removal-collecting.js';
import type { RemovalOutcome } from './removal-outcome.js';
import { RmDirectoryRemover } from './rm-directory-remover.js';
import type { RmInput } from './rm-input.js';
import type { RmOutcome } from './rm-outcome.js';
import type { RmPathRemover } from './rm-path-remover.js';
import { RmPathResolver } from './rm-path-resolver.js';
import type { RmTargetResolver } from './rm-target-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequentialPathRemovalCollector } from './sequential-path-removal-collector.js';
import { SingleRmRemover } from './single-rm-remover.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handler implementing the `rm` tool. */
export class RmHandler implements ToolHandler<RmInput> {
  private readonly removals: PathRemovalCollecting = new SequentialPathRemovalCollector();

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
    const outcome: RemovalOutcome = await this.removals.collect(
      ctx,
      input.paths,
      async (requested: string): Promise<RmOutcome> => await remover.removeOne(
        ctx,
        input,
        requested,
      ),
    );
    return this.results.text(RmHandler.report(outcome.warnings, input.verbose), {
      removed: outcome.removed,
    });
  }
}
