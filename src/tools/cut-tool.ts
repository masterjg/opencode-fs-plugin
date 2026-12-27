import { CutHandler } from './cut/cut-handler.js';
import type { CutInput } from './cut/cut-input.js';
import { CutSchema } from './cut/cut-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Select fields, characters or bytes with Linux `cut` semantics '
  + '(`-f`, `-c`, `-b`, `-d`, `--complement`, `--output-delimiter`, `-s`).';
const MUTATES = false;
const NAME = 'cut';
const PIPEABLE: PipeMode = 'filter';

/** Tool specification for the cut text tool. */
export class CutTool implements ToolSpec<CutInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new CutSchema().schema;

  private readonly handler: ToolHandler<CutInput> = new CutHandler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<CutInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
