import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import { RmHandler } from './rm/rm-handler.js';
import type { RmInput } from './rm/rm-input.js';
import { RmSchema } from './rm/rm-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Remove files, symlinks or directories with Linux `rm` semantics (`-r`, `-f`, `-d`, `-v`). '
  + 'Symlinks are removed as links; their targets are never touched. The project root is a hard stop.';
const MUTATES: boolean = true;
const NAME: string = 'rm';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `rm` filesystem tool. */
export class RmTool implements ToolSpec<RmInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: RmHandler = new RmHandler();

  public constructor() {
    this.schema = new RmSchema().schema;
  }

  public readonly run: ToolHandler<RmInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<RmInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
