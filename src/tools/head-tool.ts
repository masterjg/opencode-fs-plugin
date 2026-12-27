import { HeadHandler } from './head/head-handler.js';
import type { HeadInput } from './head/head-input.js';
import { HeadSchema } from './head/head-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Output the first part of files or stdin with Linux `head` semantics '
  + '(`-n`, `-c`, `-q`, `-v`). `skip` selects a line range such as `sed -n \'20,40p\'`.';
const MUTATES = false;
const NAME = 'head';
const PIPEABLE: PipeMode = 'filter';

/** Tool specification for the head text tool. */
export class HeadTool implements ToolSpec<HeadInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new HeadSchema().schema;

  private readonly handler: ToolHandler<HeadInput> = new HeadHandler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<HeadInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
