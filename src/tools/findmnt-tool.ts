import { FindmntHandler } from '@/tools/findmnt/findmnt-handler.js';
import type { FindmntInput } from '@/tools/findmnt/findmnt-input.js';
import { FindmntSchema } from '@/tools/findmnt/findmnt-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Findmnt tool specification delegating execution to its handler. */
export class FindmntTool implements ToolSpec<FindmntInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<FindmntInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<FindmntInput> = new FindmntHandler();

  /** Creates the findmnt tool metadata and schema. */
  public constructor() {
    this.description = 'List mounted filesystems from /proc/self/mountinfo with target, '
      + 'source, type, and options (`-T`, `-t`, `-n`).';
    this.mutates = false;
    this.name = 'findmnt';
    this.pipeable = false;
    this.schema = new FindmntSchema().schema;
  }

  /** Runs the findmnt handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<FindmntInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
