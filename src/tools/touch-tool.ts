import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import { TouchHandler } from './touch/touch-handler.js';
import type { TouchInput } from './touch/touch-input.js';
import { TouchSchema } from './touch/touch-schema.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Create empty files or update access/modification times with Linux `touch` '
  + 'semantics (`-a`, `-m`, `-c`, `-d`, `-t`, `-r`, `-h`).';
const MUTATES: boolean = true;
const NAME: string = 'touch';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `touch` filesystem tool. */
export class TouchTool implements ToolSpec<TouchInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: TouchHandler = new TouchHandler();

  public constructor() {
    this.schema = new TouchSchema().schema;
  }

  public readonly run: ToolHandler<TouchInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<TouchInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
