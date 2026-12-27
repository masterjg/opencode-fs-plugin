import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import { ReadlinkHandler } from './readlink/readlink-handler.js';
import type { ReadlinkInput } from './readlink/readlink-input.js';
import { ReadlinkSchema } from './readlink/readlink-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Print symbolic-link targets or canonical paths with Linux `readlink` semantics '
  + '(`-f`, `-e`, `-m`, `-n`).';
const MUTATES: boolean = false;
const NAME: string = 'readlink';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `readlink` filesystem tool. */
export class ReadlinkTool implements ToolSpec<ReadlinkInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<ReadlinkInput> = new ReadlinkHandler();

  /** Creates the readlink tool with its schema and handler. */
  public constructor() {
    this.schema = new ReadlinkSchema().schema;
  }

  /** Runs the readlink handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<ReadlinkInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
