import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { DateInput } from './date-input.js';
import { DateInputParser } from './date-input-parser.js';
import type { DateOptions } from './date-options.js';
import { DateTextFormatter } from './date-text-formatter.js';
import type { DateValueFormatter } from './date-value-formatter.js';
import type { DateValueParser } from './date-value-parser.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const DEFAULT_FORMAT = 'iso';

/** Executes the `date` tool using the runtime clock and formatter. */
export class DateHandler implements ToolHandler<DateInput> {
  private readonly formatter: Ro<DateValueFormatter>;

  private readonly parser: Ro<DateValueParser>;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor(
    parser: Ro<DateValueParser> = new DateInputParser(),
    formatter: Ro<DateValueFormatter> = new DateTextFormatter(),
  ) {
    this.parser = parser;
    this.formatter = formatter;
  }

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
