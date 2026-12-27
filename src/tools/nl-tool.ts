import type { IO } from '@/core/contracts/io.js';
import { NlHandler } from './nl/nl-handler.js';
import type { NlInput } from './nl/nl-input.js';
import { NlSchema } from './nl/nl-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Number lines of files or stdin (`-ba`, `-v`, `-w`, `-s`).';
const MUTATES = false;
const NAME = 'nl';
const PIPEABLE: PipeMode = 'source';

/** Tool specification for the nl text tool. */
export class NlTool implements ToolSpec<NlInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new NlSchema().schema;

  private readonly handler: ToolHandler<NlInput> = new NlHandler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<NlInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
