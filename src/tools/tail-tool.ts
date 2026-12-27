import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TailHandler } from './tail/tail-handler.js';
import type { TailInput } from './tail/tail-input.js';
import { TailSchema } from './tail/tail-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Output the last part of files or stdin with Linux `tail` semantics '
  + '(`-n`, `-n +N`, `-c`, `-q`, `-v`). Bounded follow mode (`-f`) requires one file and a '
  + 'timeout.';
const MUTATES = false;
const NAME = 'tail';
const PIPEABLE: PipeMode = 'filter';

/** Tool specification for the tail text tool. */
export class TailTool implements ToolSpec<TailInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new TailSchema().schema;

  private readonly handler: ToolHandler<TailInput> = new TailHandler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<TailInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
