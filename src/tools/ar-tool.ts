import { ArHandler } from './ar/ar-handler.js';
import type { ArInput } from './ar/ar-input.js';
import { ArSchema } from './ar/ar-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Create, list, or extract Unix `ar` archives '
  + '(GNU short names, mode and mtime preserved on create).';
const MUTATES: boolean = true;
const NAME: string = 'ar';
const PIPEABLE: ToolSpec<ArInput>['pipeable'] = false;

/** Tool specification for the `ar` archive tool. */
export class ArTool implements ToolSpec<ArInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: ToolSpec<ArInput>['pipeable'] = PIPEABLE;

  public readonly schema: TSchema = new ArSchema().schema;

  private readonly handler: ArHandler = new ArHandler();

  public readonly run: ToolHandler<ArInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<ArInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
