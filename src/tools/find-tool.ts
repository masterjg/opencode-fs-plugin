import { FindHandler } from './find/find-handler.js';
import type { FindInput } from './find/find-input.js';
import { FindSchema } from './find/find-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Find entries with Linux-like predicates: `-name`, `-iname`, `-path`, `-lname`, '
  + '`-ilname`, `-regex`, `-iregex`, `-type`, `-size`, `-mtime`, `-mmin`, `-maxdepth`, `-mindepth`, '
  + '`-empty`, `-perm`, `-uid`, `-gid`, `-user`, `-group`, `-links`, `-inum`, `-samefile`, `-fstype`, '
  + '`-newer`, `-newerXY`, `-printf`, `-L`, `-print0`. `action` can print, delete, or trash matches; '
  + 'the starting directory itself is never removed.';
const MUTATES: boolean = true;
const NAME: string = 'find';
const PIPEABLE: PipeMode = false;

/** Tool specification for the `find` filesystem tool. */
export class FindTool implements ToolSpec<FindInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: ToolHandler<FindInput> = new FindHandler();

  /** Builds the find schema metadata. */
  public constructor() {
    this.schema = new FindSchema().schema;
  }

  /** Runs the find handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(ctx, input, io);
  }
}
