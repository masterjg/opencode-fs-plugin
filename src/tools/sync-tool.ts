import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SyncHandler } from './sync/sync-handler.js';
import type { SyncInput } from './sync/sync-input.js';
import { SyncSchema } from './sync/sync-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Flush file or directory data to disk with fsync. Defaults to the project root; '
  + 'Node has no global sync syscall.';
const MUTATES: boolean = true;
const NAME: string = 'sync';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `sync` filesystem tool. */
export class SyncTool implements ToolSpec<SyncInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: SyncHandler = new SyncHandler();

  public constructor() {
    this.schema = new SyncSchema().schema;
  }

  public readonly run: ToolHandler<SyncInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<SyncInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
