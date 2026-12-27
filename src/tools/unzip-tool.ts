import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { UnzipHandler } from './unzip/unzip-handler.js';
import type { UnzipInput } from './unzip/unzip-input.js';
import { UnzipSchema } from './unzip/unzip-schema.js';

const DESCRIPTION: string = 'List or extract ZIP archives with common `unzip` semantics (`-l`, `-d`, `-o`, `-n`).';
const MUTATES: boolean = true;
const NAME: string = 'unzip';
const PIPEABLE: ToolSpec<UnzipInput>['pipeable'] = false;

/** Tool specification for the `unzip` archive tool. */
export class UnzipTool implements ToolSpec<UnzipInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: ToolSpec<UnzipInput>['pipeable'] = PIPEABLE;

  public readonly schema: TSchema = new UnzipSchema().schema;

  private readonly handler: UnzipHandler = new UnzipHandler();

  public readonly run: ToolHandler<UnzipInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<UnzipInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
