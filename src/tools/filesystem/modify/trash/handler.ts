import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Batch as TrashBatch } from '@/core/fs/trash/batch.js';
import type { Input as TrashInput } from '@/tools/filesystem/modify/trash/input.js';
import { XdgHomeTrash } from '@/core/fs/trash/xdg-home-trash.js';

/**
 * Handler implementing the `trash` tool.
 */
export class Handler implements ToolHandler<TrashInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<TrashInput>): Promise<ToolResult> {
    const batch: TrashBatch = await new XdgHomeTrash(ctx.runtime)
      .trashAll(ctx, input.paths);
    return this.results.text('', {
      trash: batch.directories.root,
      trashed: batch.trashed,
    });
  }
}
