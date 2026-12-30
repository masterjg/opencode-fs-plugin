import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Input as ReadlinkInput } from '@/tools/filesystem/inspect/readlink/input.js';
import type { Mode as ReadlinkMode } from '@/tools/filesystem/inspect/readlink/mode.js';
import { Resolver as ReadlinkResolver } from '@/tools/filesystem/inspect/readlink/resolver.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_MODE: ReadlinkMode = 'raw';

/**
 * Handler implementing the `readlink` tool.
 */
export class Handler implements ToolHandler<ReadlinkInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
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
