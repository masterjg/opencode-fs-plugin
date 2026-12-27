import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import { TruncateHandler } from './truncate/truncate-handler.js';
import type { TruncateInput } from './truncate/truncate-input.js';
import { TruncateSchema } from './truncate/truncate-schema.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Shrink or extend files to a size with Linux `truncate` semantics '
  + '(`-s`, `-r`, `-c`, `-o`). Sizes accept K, M, G, T, P and E suffixes.';
const MUTATES: boolean = true;
const NAME: string = 'truncate';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `truncate` filesystem tool. */
export class TruncateTool implements ToolSpec<TruncateInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: TruncateHandler = new TruncateHandler();

  public constructor() {
    this.schema = new TruncateSchema().schema;
  }

  public readonly run: ToolHandler<TruncateInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<TruncateInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
