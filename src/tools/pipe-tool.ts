import { PipeHandler } from '@/tools/pipe/pipe-handler.js';
import type { PipeInput } from '@/tools/pipe/pipe-input.js';
import { PipeSchema } from '@/tools/pipe/pipe-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Pipe tool specification delegating execution to its handler. */
export class PipeTool implements ToolSpec<PipeInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<PipeInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: PipeHandler = new PipeHandler();

  public constructor() {
    this.description = 'Compose fs tools into a Linux-style pipeline. Stages run sequentially; '
      + 'stdin/stdout are buffers; only pipeable tools are allowed. `output` and `append` act as a final tee.';
    this.mutates = true;
    this.name = 'pipe';
    this.pipeable = false;
    this.schema = new PipeSchema().schema;
  }

  public async run(ctx: Ro<RunContext>, input: Ro<PipeInput>): Promise<ToolResult> {
    return await this.handler.execute(ctx, input);
  }
}
