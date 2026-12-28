import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TrashInput } from './trash-input.js';
import type { TrashMover } from './trash-mover.js';
import { TrashPathMover } from './trash-path-mover.js';
import type { TrashPathProvider } from './trash-path-provider.js';
import { TrashPathResolver } from './trash-path-resolver.js';
import type { TrashPaths } from './trash-paths.js';

/** Handler implementing the `trash` tool. */
export class TrashHandler implements ToolHandler<TrashInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(ctx: Ro<RunContext>, input: Ro<TrashInput>): Promise<ToolResult> {
    const paths: TrashPathProvider = new TrashPathResolver();
    const directories: TrashPaths = paths.resolve(ctx.runtime);
    await ctx.permission.assertTrusted([`${directories.root}/*`]);
    await paths.ensure(ctx.runtime, directories);
    const mover: TrashMover = new TrashPathMover(ctx.runtime);
    const trashed: string[] = [];
    await ctx.tasks.eachSequential(input.paths, async (requested: string): Promise<void> => {
      await mover.move(
        ctx,
        requested,
        directories,
      );
      trashed.push(requested);
    });
    return this.results.text('', {
      trash: directories.root,
      trashed,
    });
  }
}
