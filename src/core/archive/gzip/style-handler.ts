import type { TransformInput as GzipTransformInput } from '@/core/archive/gzip/transform-input.js';
import { TransformRunner as GzipTransformRunner } from '@/core/archive/gzip/transform-runner.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';

/**
 * Shared gzip-style handler that resolves a transform mode and runs it.
 */
export abstract class StyleHandler<I extends GzipTransformInput> implements ToolHandler<I> {
  private readonly runner: GzipTransformRunner = new GzipTransformRunner();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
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
