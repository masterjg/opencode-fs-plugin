import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TrashBatch } from '@/core/fs/trash/trash-batch.js';
import type { TrashInput } from './trash-input.js';
import { XdgHomeTrash } from '@/core/fs/trash/xdg-home-trash.js';

/** Handler implementing the `trash` tool. */
export class TrashHandler implements ToolHandler<TrashInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(ctx: Ro<RunContext>, input: Ro<TrashInput>): Promise<ToolResult> {
    const batch: TrashBatch = await new XdgHomeTrash(ctx.runtime)
      .trashAll(ctx, input.paths);
    return this.results.text('', {
      trash: batch.directories.root,
      trashed: batch.trashed,
    });
  }
}
