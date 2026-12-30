import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { IO } from '@/core/contracts/io.js';
import type { Input as NlInput } from '@/tools/text/read/nl/input.js';
import { LineFormatter as NlLineFormatter } from '@/tools/text/read/nl/line-formatter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const FIRST_LINE_NUMBER = 1;

/**
 * Executes nl calls by numbering decoded input lines.
 */
export class Handler extends TextToolHandler<NlInput> implements ToolHandler<NlInput> {
  private readonly formatter: NlLineFormatter = new NlLineFormatter();

  private readonly results: BufferResultFactory = new BufferResultFactory();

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
    input: Ro<NlInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    let number: number = (input.start ?? FIRST_LINE_NUMBER) - FIRST_LINE_NUMBER;
    const collected = await this.collect(ctx, { input, io });
    const rows: string[] = await this.mapper.map(
      this.inputs.stream.lines(this.inputs.stream.singleChunk(collected.data)),
      (line: Ro<TextLine>): string => {
        const numbered: boolean = this.formatter.shouldNumber(line, input.all ?? false);
        if (numbered) {
          number += SequenceIndexes.next;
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
