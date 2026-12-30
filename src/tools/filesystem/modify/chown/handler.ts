import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { Applier as ChownApplier } from '@/tools/filesystem/modify/chown/applier.js';
import type { Input as ChownInput } from '@/tools/filesystem/modify/chown/input.js';
import type { Outcome as ChownOutcome } from '@/tools/filesystem/modify/chown/outcome.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Handler implementing the `chown` tool.
 */
export class Handler implements ToolHandler<ChownInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<ChownInput>): Promise<ToolResult> {
    const service: ChownApplier = new ChownApplier(ctx.runtime);
    const outcome: ChownOutcome = await service.apply(ctx, input);
    return this.results.text('', {
      changed: outcome.changed,
      gid: outcome.gid,
      uid: outcome.uid,
    });
  }
}
