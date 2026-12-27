import { PsHandler } from '@/tools/ps/ps-handler.js';
import type { PsInput } from '@/tools/ps/ps-input.js';
import { PsSchema } from '@/tools/ps/ps-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Ps tool specification delegating execution to its handler. */
export class PsTool implements ToolSpec<PsInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<PsInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: PsHandler = new PsHandler();

  public constructor() {
    this.description = 'List processes from /proc with pid, ppid, owner, state, rss and command. '
      + 'Filters by pid, user, or command regex; sorts and formats the result.';
    this.mutates = false;
    this.name = 'ps';
    this.pipeable = false;
    this.schema = new PsSchema().schema;
  }

  public async run(ctx: Ro<RunContext>, input: Ro<PsInput>): Promise<ToolResult> {
    return await this.handler.execute(ctx, input);
  }
}
