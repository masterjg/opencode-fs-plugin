import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { PathRemovalCollecting } from '@/tools/rm/path-removal-collecting.js';
import type { RemovalOutcome } from '@/tools/rm/removal-outcome.js';
import { RmdirDirectoryRemover } from './rmdir-directory-remover.js';
import type { RmdirInput } from './rmdir-input.js';
import type { RmdirOutcome } from './rmdir-outcome.js';
import type { RmdirRemover } from './rmdir-remover.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequentialPathRemovalCollector } from '@/tools/rm/sequential-path-removal-collector.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handler implementing the `rmdir` tool. */
export class RmdirHandler implements ToolHandler<RmdirInput> {
  private readonly removals: PathRemovalCollecting = new SequentialPathRemovalCollector();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(ctx: Ro<RunContext>, input: Ro<RmdirInput>): Promise<ToolResult> {
    const remover: RmdirRemover = new RmdirDirectoryRemover(ctx.runtime);
    const outcome: RemovalOutcome = await this.removals.collect(
      ctx,
      input.paths,
      async (requested: string): Promise<RmdirOutcome> => await remover.removeOne(
        ctx,
        input,
        requested,
      ),
    );
    const verboseLines: string[] = input.verbose ?? false
      ? outcome.removed.map((item: string): string => `Directory removed: ${item}`)
      : [];
    return this.results.text([...outcome.warnings, ...verboseLines].join('\n'), {
      removed: outcome.removed,
    });
  }
}
