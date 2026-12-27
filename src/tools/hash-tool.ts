import { HashHandler } from './hash/hash-handler.js';
import type { HashInput } from './hash/hash-input.js';
import { HashSchema } from './hash/hash-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Compute file checksums like `sha256sum`/`md5sum` '
  + '(`md5`, `sha1`, `sha256`, `sha512`). Hashes multiple files in parallel; omit files to hash stdin.';
const MUTATES = false;
const NAME = 'hash';
const PIPEABLE: PipeMode = 'sink';

/** Hash tool specification computing checksums for files or standard input. */
export class HashTool implements ToolSpec<HashInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema = new HashSchema().schema;

  private readonly handler: ToolHandler<HashInput> = new HashHandler();

  /** Runs the hash handler with validated input and optional stdin. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<HashInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
