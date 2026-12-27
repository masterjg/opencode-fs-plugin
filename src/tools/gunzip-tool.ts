import { GunzipHandler } from './gunzip/gunzip-handler.js';
import type { GunzipInput } from './gunzip/gunzip-input.js';
import { GunzipSchema } from './gunzip/gunzip-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Decompress gzip files or stdin (`-k`, `-f`, `-c`, suffix). '
  + 'File mode strips the suffix and removes the source unless keep is true.';
const MUTATES: boolean = true;
const NAME: string = 'gunzip';
const PIPEABLE: ToolSpec<GunzipInput>['pipeable'] = 'filter';

/** Tool specification for the `gunzip` archive tool. */
export class GunzipTool implements ToolSpec<GunzipInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: ToolSpec<GunzipInput>['pipeable'] = PIPEABLE;

  public readonly schema: TSchema = new GunzipSchema().schema;

  private readonly handler: Ro<ToolHandler<GunzipInput>> = new GunzipHandler();

  public readonly run: ToolHandler<GunzipInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<GunzipInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> => await this.handler.execute(
    ctx,
    input,
    io,
  );
}
