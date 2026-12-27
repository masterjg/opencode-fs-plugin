import { FoldHandler } from './fold/fold-handler.js';
import type { FoldInput } from './fold/fold-input.js';
import { FoldSchema } from './fold/fold-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Wrap input lines at a fixed width, optionally at spaces (`-w`, `-s`).';
const MUTATES = false;
const NAME = 'fold';
const PIPEABLE: PipeMode = 'source';

/** Tool specification for the fold text tool. */
export class FoldTool implements ToolSpec<FoldInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new FoldSchema().schema;

  private readonly handler: ToolHandler<FoldInput> = new FoldHandler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<FoldInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
