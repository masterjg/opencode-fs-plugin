import { LnHandler } from './ln/ln-handler.js';
import type { LnInput } from './ln/ln-input.js';
import { LnSchema } from './ln/ln-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Create hard or symbolic links with Linux `ln` semantics (`-s`, `-f`, `-P`, `-r`, `-v`). '
  + 'Symbolic targets may be dangling; hard-link sources must exist.';
const MUTATES: boolean = true;
const NAME: string = 'ln';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `ln` filesystem tool. */
export class LnTool implements ToolSpec<LnInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: LnHandler = new LnHandler();

  public constructor() {
    this.schema = new LnSchema().schema;
  }

  public readonly run: ToolHandler<LnInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<LnInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
