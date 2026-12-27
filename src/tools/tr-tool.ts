import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import { TrHandler } from './tr/tr-handler.js';
import type { TrInput } from './tr/tr-input.js';
import { TrSchema } from './tr/tr-schema.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Translate or delete characters with Linux `tr` semantics '
  + '(`-d`, `-s`, `-c`) and simple ranges/classes.';
const MUTATES = false;
const NAME = 'tr';
const PIPEABLE: PipeMode = 'filter';

/** Tool specification for the tr text tool. */
export class TrTool implements ToolSpec<TrInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new TrSchema().schema;

  private readonly handler: ToolHandler<TrInput> = new TrHandler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<TrInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
