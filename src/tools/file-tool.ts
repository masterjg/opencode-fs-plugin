import { FileHandler } from './file/file-handler.js';
import type { FileInput } from './file/file-input.js';
import { FileSchema } from './file/file-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Identify file types by content magic (ELF, images, archives, compression, '
  + 'SQLite, wasm, text, data).';
const MUTATES: boolean = false;
const NAME: string = 'file';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `file` filesystem tool. */
export class FileTool implements ToolSpec<FileInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<FileInput> = new FileHandler();

  public constructor() {
    this.schema = new FileSchema().schema;
  }

  /** Runs the file handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<FileInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
