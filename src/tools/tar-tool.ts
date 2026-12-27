import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TarHandler } from './tar/tar-handler.js';
import type { TarInput } from './tar/tar-input.js';
import { TarSchema } from './tar/tar-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Create, list or extract tar archives with common `tar` semantics '
  + '(`-c`, `-x`, `-t`, `-f`, `-z`, `-C`, `--strip-components`, `--exclude`). '
  + 'Create accepts `input`/`member` stream data and can consume pipe stdin; extraction rejects path escapes.';
const MUTATES: boolean = true;
const NAME: string = 'tar';
const PIPEABLE: PipeMode = 'sink';

/** Tool specification for the `tar` archive tool. */
export class TarTool implements ToolSpec<TarInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new TarSchema().schema;

  private readonly handler: Ro<ToolHandler<TarInput>> = new TarHandler();

  public readonly run: ToolHandler<TarInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> => await this.handler.execute(
    ctx,
    input,
    io,
  );
}
