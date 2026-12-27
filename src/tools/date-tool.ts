import { DateHandler } from './date/date-handler.js';
import type { DateInput } from './date/date-input.js';
import { DateSchema } from './date/date-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Print the current date or a parsed date as ISO, Unix seconds, RFC 2822, '
  + 'or JS date text (`-u`, `-d`, `-I`).';
const MUTATES: boolean = false;
const NAME: string = 'date';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `date` service tool. */
export class DateTool implements ToolSpec<DateInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: PipeMode;

  public readonly schema: TSchema;

  private readonly handler: DateHandler = new DateHandler();

  public constructor() {
    this.description = DESCRIPTION;
    this.mutates = MUTATES;
    this.name = NAME;
    this.pipeable = PIPEABLE;
    this.schema = new DateSchema().schema;
  }

  public async run(ctx: Ro<RunContext>, input: Ro<DateInput>): Promise<ToolResult> {
    return await this.handler.execute(ctx, input);
  }
}
