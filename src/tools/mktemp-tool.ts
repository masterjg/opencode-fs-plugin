import type { IO } from '@/core/contracts/io.js';
import { MktempHandler } from './mktemp/mktemp-handler.js';
import type { MktempInput } from './mktemp/mktemp-input.js';
import { MktempSchema } from './mktemp/mktemp-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Create a unique temporary file or directory with Linux `mktemp` semantics '
  + '(`-d`, `-p`, `-t`). The default directory is the OS temp directory.';
const MUTATES: boolean = true;
const NAME: string = 'mktemp';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `mktemp` filesystem tool. */
export class MktempTool implements ToolSpec<MktempInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<MktempInput> = new MktempHandler();

  /** Creates the mktemp tool with its schema and handler. */
  public constructor() {
    this.schema = new MktempSchema().schema;
  }

  /** Runs the mktemp handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<MktempInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
