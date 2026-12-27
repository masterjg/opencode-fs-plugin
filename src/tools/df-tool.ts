import { DfHandler } from '@/tools/df/df-handler.js';
import type { DfInput } from '@/tools/df/df-input.js';
import { DfSchema } from '@/tools/df/df-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Df tool specification delegating execution to its handler. */
export class DfTool implements ToolSpec<DfInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<DfInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<DfInput> = new DfHandler();

  /** Creates the df tool metadata and schema. */
  public constructor() {
    this.description = 'Report filesystem space usage with Linux `df` semantics (`-h`, `-i`, `-T`, `-a`).';
    this.mutates = false;
    this.name = 'df';
    this.pipeable = false;
    this.schema = new DfSchema().schema;
  }

  /** Runs the df handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<DfInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
