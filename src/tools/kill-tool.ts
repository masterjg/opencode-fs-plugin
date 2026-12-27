import { KillHandler } from '@/tools/kill/kill-handler.js';
import type { KillInput } from '@/tools/kill/kill-input.js';
import { KillSchema } from '@/tools/kill/kill-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Kill tool specification delegating execution to its handler. */
export class KillTool implements ToolSpec<KillInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<KillInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: KillHandler = new KillHandler();

  public constructor() {
    this.description = 'Send a signal to processes (`HUP`, `INT`, `QUIT`, `KILL`, `TERM`, '
      + '`USR1`, `USR2`, `STOP`, `CONT`). Pid 1 and process groups are never targeted.';
    this.mutates = true;
    this.name = 'kill';
    this.pipeable = false;
    this.schema = new KillSchema().schema;
  }

  public async run(ctx: Ro<RunContext>, input: Ro<KillInput>): Promise<ToolResult> {
    return await this.handler.execute(ctx, input);
  }
}
