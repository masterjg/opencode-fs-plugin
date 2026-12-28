import type { GzipTransformInput } from './gzip-transform-input.js';
import { GzipTransformRunner } from './gzip-transform-runner.js';

import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TransformMode } from './transform-mode.js';

/** Shared gzip-style handler that resolves a transform mode and runs it. */
export abstract class GzipStyleHandler<I extends GzipTransformInput> implements ToolHandler<I> {
  private readonly runner: GzipTransformRunner = new GzipTransformRunner();

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<I>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const mode: TransformMode = this.mode(input);
    return await this.runner.run(ctx, {
      input,
      io,
      mode,
    });
  }

  protected abstract mode(input: Ro<I>): TransformMode;
}
