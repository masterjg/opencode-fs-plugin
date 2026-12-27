import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TacHandler } from './tac/tac-handler.js';
import type { TacInput } from './tac/tac-input.js';
import { TacSchema } from './tac/tac-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Print files or stdin with the line order reversed.';
const MUTATES = false;
const NAME = 'tac';
const PIPEABLE: PipeMode = 'source';

/** Tool specification for the tac text tool. */
export class TacTool implements ToolSpec<TacInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new TacSchema().schema;

  private readonly handler: ToolHandler<TacInput> = new TacHandler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<TacInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
