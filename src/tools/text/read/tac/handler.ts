import { BlockResultBuilder } from '@/core/text/block-result-builder.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/core/text/collected-text-input.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Input as TacInput } from '@/tools/text/read/tac/input.js';
import { LineReverser as TacLineReverser } from '@/tools/text/read/tac/line-reverser.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Executes tac calls by collecting input lines and reversing their order.
 */
export class Handler extends TextToolHandler<TacInput> implements ToolHandler<TacInput> {
  private readonly results: FactoryResultBuilder = new BlockResultBuilder(new BufferResultFactory());

  private readonly reverser: TacLineReverser = new TacLineReverser();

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
    input: Ro<TacInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const collected: CollectedTextInput = await this.collect(ctx, { input, io });
    return this.results.build(this.reverser.reverse(await this.mapper.map(
      this.inputs.stream.lines(this.inputs.stream.singleChunk(collected.data)),
      (line: Ro<TextLine>): string => line.text,
    )));
  }
}
