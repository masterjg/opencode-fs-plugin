import { PgrepHandler } from '@/tools/pgrep/pgrep-handler.js';
import type { PgrepInput } from '@/tools/pgrep/pgrep-input.js';
import { PgrepSchema } from '@/tools/pgrep/pgrep-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Pgrep tool specification delegating execution to its handler. */
export class PgrepTool implements ToolSpec<PgrepInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<PgrepInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: PgrepHandler = new PgrepHandler();

  public constructor() {
    this.description = 'Find processes by name or command-line regex using /proc '
      + '(`-f`, `-i`, `-u`, `-n`, `-o`, `-c`).';
    this.mutates = false;
    this.name = 'pgrep';
    this.pipeable = false;
    this.schema = new PgrepSchema().schema;
  }

  public async run(ctx: Ro<RunContext>, input: Ro<PgrepInput>): Promise<ToolResult> {
    return await this.handler.execute(ctx, input);
  }
}
