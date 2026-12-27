import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { RmdirDirectoryRemover } from './remove-rmdir-directory.js';
import type { RmdirInput } from './rmdir-input.js';
import type { RmdirOutcome } from './rmdir-outcome.js';
import type { RmdirRemover } from './rmdir-remover.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handler implementing the `rmdir` tool. */
export class RmdirHandler implements ToolHandler<RmdirInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(ctx: Ro<RunContext>, input: Ro<RmdirInput>): Promise<ToolResult> {
    const remover: RmdirRemover = new RmdirDirectoryRemover(ctx.runtime);
    const removed: string[] = [];
    const warnings: string[] = [];
    await ctx.tasks.eachSequential(input.paths, async (requested: string): Promise<void> => {
      const outcome: RmdirOutcome = await remover.removeOne(
        ctx,
        input,
        requested,
      );
      removed.push(...outcome.removed);
      warnings.push(...outcome.warnings);
    });
    const verboseLines: string[] = input.verbose ?? false
      ? removed.map((item: string): string => `Directory removed: ${item}`)
      : [];
    return this.results.text([...warnings, ...verboseLines].join('\n'), { removed });
  }
}
