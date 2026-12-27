import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { StatHandler } from './stat/stat-handler.js';
import type { StatInput } from './stat/stat-input.js';
import { StatSchema } from './stat/stat-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Stat tool specification delegating to its handler. */
export class StatTool implements ToolSpec<StatInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<StatInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<StatInput> = new StatHandler();

  /** Creates the stat tool with its schema and handler. */
  public constructor() {
    this.description = 'Display file or filesystem status with Linux `stat` semantics (`-L`, `-c`, `-t`, `-f`). '
      + 'Supports common and extended tokens for path, size, type, mode, owner, times, birth time, device, inode, '
      + 'mount point, filesystem type and SELinux context.';
    this.mutates = false;
    this.name = 'stat';
    this.pipeable = false;
    this.schema = new StatSchema().schema;
  }

  /** Runs the stat handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<StatInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
