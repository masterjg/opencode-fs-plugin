import { MvHandler } from './mv/mv-handler.js';
import type { MvInput } from './mv/mv-input.js';
import { MvSchema } from './mv/mv-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Move or rename files and directories with Linux `mv` semantics (`-f`, `-n`, `-u`, `-v`). '
  + 'Cross-device moves fall back to copy-then-remove.';
const MUTATES: boolean = true;
const NAME: string = 'mv';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `mv` filesystem tool. */
export class MvTool implements ToolSpec<MvInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: MvHandler = new MvHandler();

  public constructor() {
    this.schema = new MvSchema().schema;
  }

  public readonly run: ToolHandler<MvInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<MvInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
