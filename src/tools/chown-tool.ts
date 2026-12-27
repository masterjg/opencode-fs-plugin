import { ChownHandler } from './chown/chown-handler.js';
import type { ChownInput } from './chown/chown-input.js';
import { ChownSchema } from './chown/chown-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Change file owner and/or group by name or id (`-R`, `-h`). '
  + 'At least one of user or group is required.';
const MUTATES: boolean = true;
const NAME: string = 'chown';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `chown` filesystem tool. */
export class ChownTool implements ToolSpec<ChownInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: ChownHandler = new ChownHandler();

  public constructor() {
    this.schema = new ChownSchema().schema;
  }

  public readonly run: ToolHandler<ChownInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<ChownInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
