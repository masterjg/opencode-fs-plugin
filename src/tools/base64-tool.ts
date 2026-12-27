import { Base64Handler } from './base64/base64-handler.js';
import type { Base64Input } from './base64/base64-input.js';
import { Base64Schema } from './base64/base64-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION = 'Encode files or stdin as base64, or decode base64 (`-d`, `-i`, `-w`). '
  + 'Decoded bytes may be binary.';
const MUTATES = false;
const NAME = 'base64';
const PIPEABLE: PipeMode = 'source';

/** Tool specification for the base64 text tool. */
export class Base64Tool implements ToolSpec<Base64Input> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new Base64Schema().schema;

  private readonly handler: ToolHandler<Base64Input> = new Base64Handler();

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<Base64Input>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
