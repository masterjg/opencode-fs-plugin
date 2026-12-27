import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import { RmdirHandler } from './rmdir/rmdir-handler.js';
import type { RmdirInput } from './rmdir/rmdir-input.js';
import { RmdirSchema } from './rmdir/rmdir-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Remove one or more empty directories with Linux `rmdir` semantics (`-p`, `-v`, '
  + '`--ignore-fail-on-non-empty`). Symlinks and non-empty directories are refused.';
const MUTATES: boolean = true;
const NAME: string = 'rmdir';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `rmdir` filesystem tool. */
export class RmdirTool implements ToolSpec<RmdirInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: RmdirHandler = new RmdirHandler();

  public constructor() {
    this.schema = new RmdirSchema().schema;
  }

  public readonly run: ToolHandler<RmdirInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<RmdirInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
