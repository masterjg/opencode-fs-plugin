import { DuHandler } from '@/tools/du/du-handler.js';
import type { DuInput } from '@/tools/du/du-input.js';
import { DuSchema } from '@/tools/du/du-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Du tool specification delegating execution to its handler. */
export class DuTool implements ToolSpec<DuInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<DuInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<DuInput> = new DuHandler();

  /** Creates the du tool metadata and schema. */
  public constructor() {
    this.description = 'Estimate file and directory space usage with Linux `du` semantics '
      + '(`-s`, `-a`, `-h`, `-c`, `-d`, `-L`, `-x`). Hard links are counted once.';
    this.mutates = false;
    this.name = 'du';
    this.pipeable = false;
    this.schema = new DuSchema().schema;
  }

  /** Runs the du handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<DuInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
