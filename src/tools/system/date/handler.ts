import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Input as DateInput } from '@/tools/system/date/input.js';
import { InputParser as DateInputParser } from '@/tools/system/date/input-parser.js';
import type { Options as DateOptions } from '@/tools/system/date/options.js';
import { TextFormatter as DateTextFormatter } from '@/tools/system/date/text-formatter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_FORMAT = 'iso';

/**
 * Executes the `date` tool using the runtime clock and formatter.
 */
export class Handler implements ToolHandler<DateInput> {
  private readonly formatter: DateTextFormatter;

  private readonly parser: DateInputParser;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Creates the handler instance.
   *
   * @param parser The parser input.
   * @param formatter The formatter input.
   */
  public constructor(
    parser: DateInputParser = new DateInputParser(),
    formatter: DateTextFormatter = new DateTextFormatter(),
  ) {
    this.parser = parser;
    this.formatter = formatter;
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<DateInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const date: Date = this.parser.parse(input.value, ctx.runtime.now());
    const options: DateOptions = {
      format: input.format ?? DEFAULT_FORMAT,
      utc: input.utc ?? false,
    };
    return this.results.text(this.formatter.format(date, options), { epoch: date.getTime() });
  }
}
