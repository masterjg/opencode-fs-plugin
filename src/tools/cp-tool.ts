import { CpHandler } from './cp/cp-handler.js';
import type { CpInput } from './cp/cp-input.js';
import { CpSchema } from './cp/cp-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Copy files and directories with Linux `cp` semantics '
  + '(`-r`, `-a`, `-f`, `-n`, `-u`, `-p`, `-L`, `-v`). '
  + 'Multiple sources require a directory destination.';
const MUTATES: boolean = true;
const NAME: string = 'cp';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `cp` filesystem tool. */
export class CpTool implements ToolSpec<CpInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: CpHandler = new CpHandler();

  public constructor() {
    this.schema = new CpSchema().schema;
  }

  public readonly run: ToolHandler<CpInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<CpInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
