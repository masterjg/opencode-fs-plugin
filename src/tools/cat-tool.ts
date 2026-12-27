import { CatHandler } from './cat/cat-handler.js';
import type { CatInput } from './cat/cat-input.js';
import { CatSchema } from './cat/cat-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Concatenate files or stdin with Linux `cat` semantics '
  + '(`-n`, `-b`, `-s`, `-E`, `-T`, `-A`, `-v`).';
const MUTATES = false;
const NAME = 'cat';
const PIPEABLE: PipeMode = 'source';

/** Tool specification for the cat text tool. */
export class CatTool implements ToolSpec<CatInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new CatSchema().schema;

  private readonly handler: ToolHandler<CatInput> = new CatHandler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<CatInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
