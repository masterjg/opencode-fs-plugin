import type { GzipInput } from './gzip-input.js';
import { GzipTransform } from './compress-gzip.js';
import { GzipTransformRunner } from '@/tools/shared/gzip/run-gzip-transform.js';
import type { GzipTransformRunning } from '@/tools/shared/gzip/gzip-transform-running.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SIX } from '@/core/support/numbers/six.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TransformMode } from '@/tools/shared/gzip/transform-mode.js';

/** Handler implementing the `gzip` tool. */
export class GzipHandler implements ToolHandler<GzipInput> {
  private readonly defaultLevel: number = SIX;

  private readonly runner: Ro<GzipTransformRunning> = new GzipTransformRunner();

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<GzipInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const mode: TransformMode = new GzipTransform(input.level ?? this.defaultLevel);
    return await this.runner.run(ctx, {
      input,
      io,
      mode,
    });
  }
}
