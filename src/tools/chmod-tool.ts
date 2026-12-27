import { ChmodHandler } from './chmod/chmod-handler.js';
import type { ChmodInput } from './chmod/chmod-input.js';
import { ChmodSchema } from './chmod/chmod-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Change file modes with Linux `chmod` semantics (`-R`, `--reference`, `-v`, `-c`, `-f`). '
  + 'Supports octal and symbolic modes.';
const MUTATES: boolean = true;
const NAME: string = 'chmod';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `chmod` filesystem tool. */
export class ChmodTool implements ToolSpec<ChmodInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: ChmodHandler = new ChmodHandler();

  public constructor() {
    this.schema = new ChmodSchema().schema;
  }

  public readonly run: ToolHandler<ChmodInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<ChmodInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
