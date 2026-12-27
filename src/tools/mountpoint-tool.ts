import type { IO } from '@/core/contracts/io.js';
import { MountpointHandler } from '@/tools/mountpoint/mountpoint-handler.js';
import type { MountpointInput } from '@/tools/mountpoint/mountpoint-input.js';
import { MountpointSchema } from '@/tools/mountpoint/mountpoint-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Mountpoint tool specification delegating execution to its handler. */
export class MountpointTool implements ToolSpec<MountpointInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<MountpointInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<MountpointInput> = new MountpointHandler();

  /** Creates the mountpoint tool metadata and schema. */
  public constructor() {
    this.description = 'Report whether paths are mount points by comparing device ids with their parent (`-q`).';
    this.mutates = false;
    this.name = 'mountpoint';
    this.pipeable = false;
    this.schema = new MountpointSchema().schema;
  }

  /** Runs the mountpoint handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<MountpointInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
