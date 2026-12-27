import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import { TrashHandler } from './trash/trash-handler.js';
import type { TrashInput } from './trash/trash-input.js';
import { TrashSchema } from './trash/trash-schema.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Move files or directories to the XDG home trash instead of deleting them permanently. '
  + 'Cross-filesystem moves are refused; use `rm` or a mount trash helper for those.';
const MUTATES: boolean = true;
const NAME: string = 'trash';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `trash` filesystem tool. */
export class TrashTool implements ToolSpec<TrashInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: TrashHandler = new TrashHandler();

  public constructor() {
    this.schema = new TrashSchema().schema;
  }

  public readonly run: ToolHandler<TrashInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<TrashInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
