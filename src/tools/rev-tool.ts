import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import { RevHandler } from './rev/rev-handler.js';
import type { RevInput } from './rev/rev-input.js';
import { RevSchema } from './rev/rev-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Reverse the characters of every line from files or stdin.';
const MUTATES = false;
const NAME = 'rev';
const PIPEABLE: PipeMode = 'source';

/** Tool specification for the rev text tool. */
export class RevTool implements ToolSpec<RevInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new RevSchema().schema;

  private readonly handler: ToolHandler<RevInput> = new RevHandler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<RevInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
