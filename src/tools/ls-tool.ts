import type { IO } from '@/core/contracts/io.js';
import { LsHandler } from './ls/ls-handler.js';
import type { LsInput } from './ls/ls-input.js';
import { LsSchema } from './ls/ls-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Ls tool specification delegating to its handler. */
export class LsTool implements ToolSpec<LsInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<LsInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<LsInput> = new LsHandler();

  /** Creates the ls tool with its schema and handler. */
  public constructor() {
    this.description = 'List files and directories with Linux `ls` semantics (`-a`, `-A`, `-l`, `-h`, `-R`, `-d`, '
      + '`-i`, `-F`, `-t`, `-S`, `-r`, `-1`, `-s`, `-n`, `-g`, `-o`, `-p`, `-Q`, `-v`, `-X`, `--time-style`, '
      + '`--hide`, `--ignore`, `--group-directories-first`).';
    this.mutates = false;
    this.name = 'ls';
    this.pipeable = false;
    this.schema = new LsSchema().schema;
  }

  /** Runs the ls handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<LsInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
