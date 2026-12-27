import { CpioHandler } from './cpio/cpio-handler.js';
import type { CpioInput } from './cpio/cpio-input.js';
import { CpioSchema } from './cpio/cpio-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Create, list, or extract newc cpio archives (`-o`, `-t`, `-i`); supports stdin create and '
  + 'traversal-safe extraction.';
const MUTATES: boolean = true;
const NAME: string = 'cpio';
const PIPEABLE: ToolSpec<CpioInput>['pipeable'] = 'sink';

/** Tool specification for the `cpio` archive tool. */
export class CpioTool implements ToolSpec<CpioInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: ToolSpec<CpioInput>['pipeable'] = PIPEABLE;

  public readonly schema: TSchema = new CpioSchema().schema;

  private readonly handler: Ro<ToolHandler<CpioInput>> = new CpioHandler();

  public readonly run: ToolHandler<CpioInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> => await this.handler.execute(
    ctx,
    input,
    io,
  );
}
