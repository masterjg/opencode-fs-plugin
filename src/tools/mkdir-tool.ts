import { MkdirHandler } from './mkdir/mkdir-handler.js';
import type { MkdirInput } from './mkdir/mkdir-input.js';
import { MkdirSchema } from './mkdir/mkdir-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Create a directory with Linux `mkdir` semantics (`-p`, `-m`, `-v`). '
  + 'Targets outside the project, including through symlinks, require external_directory approval.';
const MUTATES: boolean = true;
const NAME: string = 'mkdir';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `mkdir` filesystem tool. */
export class MkdirTool implements ToolSpec<MkdirInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: MkdirHandler = new MkdirHandler();

  public constructor() {
    this.schema = new MkdirSchema().schema;
  }

  public readonly run: ToolHandler<MkdirInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<MkdirInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
