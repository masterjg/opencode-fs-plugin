import { IdHandler } from './id/id-handler.js';
import type { IdInput } from './id/id-input.js';
import { IdSchema } from './id/id-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Print the current uid, gid, and group memberships with names (`-u`, `-g`, `-G`).';
const MUTATES: boolean = false;
const NAME: string = 'id';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `id` service tool. */
export class IdTool implements ToolSpec<IdInput> {
  public readonly schema: TSchema = new IdSchema().schema;

  private readonly descriptionValue: string = DESCRIPTION;

  private readonly handler: IdHandler = new IdHandler();

  private readonly mutatesValue: boolean = MUTATES;

  private readonly nameValue: string = NAME;

  private readonly pipeableValue: PipeMode = PIPEABLE;

  public get description(): string {
    return this.descriptionValue;
  }

  public get mutates(): boolean {
    return this.mutatesValue;
  }

  public get name(): string {
    return this.nameValue;
  }

  public get pipeable(): PipeMode {
    return this.pipeableValue;
  }

  public async run(ctx: Ro<RunContext>, input: Ro<IdInput>): Promise<ToolResult> {
    return await this.handler.execute(ctx, input);
  }
}
