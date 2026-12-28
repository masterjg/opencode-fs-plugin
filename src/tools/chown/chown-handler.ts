import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ChownApplier } from './chown-applier.js';
import type { ChownInput } from './chown-input.js';
import type { ChownOutcome } from './chown-outcome.js';
import type { ChownService } from './chown-service.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handler implementing the `chown` tool. */
export class ChownHandler implements ToolHandler<ChownInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(ctx: Ro<RunContext>, input: Ro<ChownInput>): Promise<ToolResult> {
    const service: ChownService = new ChownApplier(ctx.runtime);
    const outcome: ChownOutcome = await service.apply(ctx, input);
    return this.results.text('', {
      changed: outcome.changed,
      gid: outcome.gid,
      uid: outcome.uid,
    });
  }
}
