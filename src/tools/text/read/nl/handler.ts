import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { IO } from '@/core/contracts/io.js';
import type { Input as NlInput } from './input.js';
import { LineFormatter as NlLineFormatter } from './line-formatter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/** Executes nl calls by numbering decoded input lines. */
export class Handler extends TextToolHandler<NlInput> implements ToolHandler<NlInput> {
  private readonly formatter: NlLineFormatter = new NlLineFormatter();

  private readonly one: number = Digits.one;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<NlInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    let number: number = (input.start ?? this.one) - this.one;
    const collected = await this.collect(ctx, { input, io });
    const rows: string[] = await this.mapper.map(
      this.inputs.stream.lines(this.inputs.stream.singleChunk(collected.data)),
      (line: Ro<TextLine>): string => {
        const numbered: boolean = this.formatter.shouldNumber(line, input.all ?? false);
        if (numbered) {
          number += this.one;
        }
        return this.formatter.format(
          line,
          number,
          input,
          numbered,
        );
      },
    );
    return this.results.text(rows.join(''), { lines: rows.length });
  }
}
