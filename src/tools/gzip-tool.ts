import { GzipHandler } from './gzip/gzip-handler.js';
import type { GzipInput } from './gzip/gzip-input.js';
import { GzipSchema } from './gzip/gzip-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Compress files or stdin with gzip semantics (`-k`, `-f`, `-c`, `-1`..`-9`). '
  + 'File mode writes `<name>.gz` and removes the source unless keep is true.';
const MUTATES: boolean = true;
const NAME: string = 'gzip';
const PIPEABLE: ToolSpec<GzipInput>['pipeable'] = 'filter';

/** Tool specification for the `gzip` archive tool. */
export class GzipTool implements ToolSpec<GzipInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: ToolSpec<GzipInput>['pipeable'] = PIPEABLE;

  public readonly schema: TSchema = new GzipSchema().schema;

  private readonly handler: Ro<ToolHandler<GzipInput>> = new GzipHandler();

  public readonly run: ToolHandler<GzipInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<GzipInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> => await this.handler.execute(
    ctx,
    input,
    io,
  );
}
