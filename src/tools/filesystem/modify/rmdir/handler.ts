import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { RemovalOutcome } from '@/core/fs/paths/operations/removal-outcome.js';
import { DirectoryRemover as RmdirDirectoryRemover } from '@/tools/filesystem/modify/rmdir/directory-remover.js';
import type { Input as RmdirInput } from '@/tools/filesystem/modify/rmdir/input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequentialPathRemovalCollector } from '@/tools/filesystem/modify/rm/sequential-path-removal-collector.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Handler implementing the `rmdir` tool.
 */
export class Handler implements ToolHandler<RmdirInput> {
  private readonly removals: SequentialPathRemovalCollector = new SequentialPathRemovalCollector();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<RmdirInput>): Promise<ToolResult> {
    const remover: RmdirDirectoryRemover = new RmdirDirectoryRemover(ctx.runtime);
    const outcome: RemovalOutcome = await this.removals.collect(
      ctx,
      input.paths,
      async (requested: string): Promise<RemovalOutcome> => await remover.removeOne(
        ctx,
        input,
        requested,
      ),
    );
    return this.results.text(outcome.warnings.join('\n'), {
      removed: outcome.removed,
    });
  }
}
