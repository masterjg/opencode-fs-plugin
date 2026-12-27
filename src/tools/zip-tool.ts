import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZipHandler } from './zip/zip-handler.js';
import type { ZipInput } from './zip/zip-input.js';
import { ZipSchema } from './zip/zip-schema.js';

const DESCRIPTION: string = 'Create ZIP archives with common `zip` semantics (`-r` is implicit, '
  + 'compression level 0-9). Accepts `input`/`member` stream data and can consume pipe stdin.';
const MUTATES: boolean = true;
const NAME: string = 'zip';
const PIPEABLE: PipeMode = 'sink';

/** Tool specification for the `zip` archive tool. */
export class ZipTool implements ToolSpec<ZipInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new ZipSchema().schema;

  private readonly handler: Ro<ToolHandler<ZipInput>> = new ZipHandler();

  public readonly run: ToolHandler<ZipInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<ZipInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> => await this.handler.execute(
    ctx,
    input,
    io,
  );
}
