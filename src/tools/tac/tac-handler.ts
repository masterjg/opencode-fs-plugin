import { BlockResultBuilder } from '@/tools/shared/text/block-result-builder.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/tools/shared/text/collected-text-input.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TacInput } from './tac-input.js';
import type { TacLineReversal } from './tac-line-reversal.js';
import { TacLineReverser } from './tac-line-reverser.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import { TextToolHandler } from '@/tools/shared/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Executes tac calls by collecting input lines and reversing their order. */
export class TacHandler extends TextToolHandler<TacInput> implements ToolHandler<TacInput> {
  private readonly results: TextResultBuilder = new BlockResultBuilder(new BufferResultFactory());

  private readonly reverser: TacLineReversal = new TacLineReverser();

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TacInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const collected: CollectedTextInput = await this.collect(ctx, { input, io });
    const rows: string[] = await this.mapper.map(
      this.inputs.stream.lines(this.inputs.stream.singleChunk(collected.data)),
      (line: Ro<TextLine>): string => line.text,
    );
    return this.results.build(this.reverser.reverse(rows));
  }
}
