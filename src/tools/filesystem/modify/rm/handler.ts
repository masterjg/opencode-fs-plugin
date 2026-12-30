import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { RemovalOutcome } from '@/core/fs/paths/operations/removal-outcome.js';
import { DirectoryRemover as RmDirectoryRemover } from '@/tools/filesystem/modify/rm/directory-remover.js';
import type { Input as RmInput } from '@/tools/filesystem/modify/rm/input.js';
import { PathResolver as RmPathResolver } from '@/tools/filesystem/modify/rm/path-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequentialPathRemovalCollector } from '@/tools/filesystem/modify/rm/sequential-path-removal-collector.js';
import { SingleRmRemover } from '@/tools/filesystem/modify/rm/single-rm-remover.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Handler implementing the `rm` tool.
 */
export class Handler implements ToolHandler<RmInput> {
  private readonly removals: SequentialPathRemovalCollector = new SequentialPathRemovalCollector();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Reports the configured value.
   *
   * @param lines The lines input.
   * @param verbose The verbose input.
   * @returns The resulting value.
   */
  private static report(lines: readonly string[], verbose: boolean = true): string {
    return verbose ? lines.join('\n') : '';
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<RmInput>): Promise<ToolResult> {
    const resolver: RmPathResolver = new RmPathResolver();
    const remover: SingleRmRemover = new SingleRmRemover(
      resolver,
      new RmDirectoryRemover(ctx.runtime),
    );
    const outcome: RemovalOutcome = await this.removals.collectRemoving(
      ctx,
      input.paths,
      input,
      remover,
    );
    return this.results.text(Handler.report(outcome.warnings, input.verbose), {
      removed: outcome.removed,
    });
  }
}
