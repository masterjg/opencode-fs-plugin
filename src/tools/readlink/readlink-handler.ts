import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { ReadlinkInput } from './readlink-input.js';
import type { ReadlinkMode } from './readlink-mode.js';
import { ReadlinkResolver } from './readlink-resolver.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const DEFAULT_MODE: ReadlinkMode = 'raw';

/** Handler implementing the `readlink` tool. */
export class ReadlinkHandler implements ToolHandler<ReadlinkInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(ctx: Ro<RunContext>, input: Ro<ReadlinkInput>): Promise<ToolResult> {
    const mode: ReadlinkMode = input.mode ?? DEFAULT_MODE;
    const resolver: ReadlinkResolver = new ReadlinkResolver(ctx.runtime);
    const results: string[] = [];
    await ctx.tasks.eachSequential(input.paths, async (requested: string): Promise<void> => {
      const target: ResolvedTarget = await resolver.requested(
        ctx,
        mode,
        requested,
      );
      await ctx.permission.assert([{ boundary: target.full, target }]);
      results.push(await resolver.resolve(
        ctx,
        target,
        mode,
        requested,
      ));
    });
    const noNewline: boolean = input.noNewline ?? false;
    const text: string = results.join(noNewline ? '' : '\n');
    return this.results.text(noNewline ? text : `${text}\n`, {
      mode,
      paths: input.paths,
    });
  }
}
