import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { IO } from '@/core/contracts/io.js';
import type { NlInput } from './nl-input.js';
import { NlLineFormatter } from './nl-line-formatter.js';
import type { NlLineFormatting } from './nl-line-formatting.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import { TextToolHandler } from '@/tools/shared/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Executes nl calls by numbering decoded input lines. */
export class NlHandler extends TextToolHandler<NlInput> implements ToolHandler<NlInput> {
  private readonly formatter: NlLineFormatting = new NlLineFormatter();

  private readonly one: number = ONE;

  private readonly results: ResultFactory = new BufferResultFactory();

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
