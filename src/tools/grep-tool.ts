import { GrepHandler } from './grep/grep-handler.js';
import type { GrepInput } from './grep/grep-input.js';
import { GrepSchema } from './grep/grep-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Search file contents with Linux `grep` semantics (`-i`, '
  + '`-v`, `-n`, `-H`, `-h`, `-l`, `-L`, `-c`, `-o`, `-w`, `-x`, `-F`, `-r`, '
  + '`-A/-B/-C`, `--include`, `--exclude`).';
const MUTATES = false;
const NAME = 'grep';
const PIPEABLE: PipeMode = 'filter';

/** Grep tool specification searching file contents with Linux grep semantics. */
export class GrepTool implements ToolSpec<GrepInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new GrepSchema().schema;

  private readonly handler: ToolHandler<GrepInput> = new GrepHandler();

  /** Runs the grep handler with validated input and optional stdin. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<GrepInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
