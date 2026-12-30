import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Base handler that collects paths whose application succeeded.
 */
export abstract class PathChangeToolHandler<TInput> implements ToolHandler<TInput> {
  protected readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Executes the changes.
   *
   * @param ctx The ctx input.
   * @param paths The paths input.
   * @param apply The apply input.
   * @returns The resulting value.
   */
  protected async executeChanges(
    ctx: Ro<RunContext>,
    paths: readonly string[],
    apply: (requested: string) => Promise<boolean>,
  ): Promise<ToolResult> {
    const changed: string[] = [];
    await ctx.tasks.eachSequential(paths, async (requested: string): Promise<void> => {
      if (await apply(requested)) {
        changed.push(requested);
      }
    });
    return this.results.text('', { changed });
  }

  public abstract execute(
    ctx: Ro<RunContext>,
    input: Ro<TInput>,
    io: Ro<IO>,
  ): Promise<ToolResult>;
}
