import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { Input as FoldInput } from '@/tools/text/transform/fold/input.js';
import { LineWrapper as FoldLineWrapper } from '@/tools/text/transform/fold/line-wrapper.js';
import type { IO } from '@/core/contracts/io.js';
import { JoinedResultBuilder } from '@/core/text/joined-result-builder.js';
import type { TextInput as LineTextInput } from '@/core/text/line/text-input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_WIDTH = 80;

const NEWLINE = '\n';

/**
 * Executes fold calls by wrapping decoded input lines.
 */
export class Handler extends TextToolHandler<FoldInput> implements ToolHandler<FoldInput> {
  private readonly results: FactoryResultBuilder = new JoinedResultBuilder(new BufferResultFactory());

  private readonly wrapper: FoldLineWrapper = new FoldLineWrapper();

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
    input: Ro<FoldInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const opened: LineTextInput = await this.readLines(ctx, { input, io });
    const width: number = input.width ?? DEFAULT_WIDTH;
    const spaces: boolean = input.spaces ?? false;
    const rows: string[] = await this.mapper.map(
      opened.stream,
      (line: Ro<TextLine>): readonly string[] => this.wrapper
        .wrap(line.text, width, spaces)
        .map((chunk: string): string => `${chunk}${NEWLINE}`),
    );
    return this.results.build(rows);
  }
}
