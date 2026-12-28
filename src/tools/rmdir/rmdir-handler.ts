import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';

import type { RemovalOutcome } from '@/core/fs/paths/removal-outcome.js';
import { RmdirDirectoryRemover } from './rmdir-directory-remover.js';
import type { RmdirInput } from './rmdir-input.js';

import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequentialPathRemovalCollector } from '@/tools/rm/sequential-path-removal-collector.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handler implementing the `rmdir` tool. */
export class RmdirHandler implements ToolHandler<RmdirInput> {
  private readonly removals: SequentialPathRemovalCollector = new SequentialPathRemovalCollector();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(ctx: Ro<RunContext>, input: Ro<RmdirInput>): Promise<ToolResult> {
    const remover: RmdirDirectoryRemover = new RmdirDirectoryRemover(ctx.runtime);
    const outcome: RemovalOutcome = await this.removals.collectRemoving(
      ctx,
      input.paths,
      input,
      remover,
    );
    const verboseLines: string[] = input.verbose ?? false
      ? outcome.removed.map((item: string): string => `Directory removed: ${item}`)
      : [];
    return this.results.text([...outcome.warnings, ...verboseLines].join('\n'), {
      removed: outcome.removed,
    });
  }
}
