import { AliasInputResolver } from '@/core/input/alias-list.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TeeInput } from './tee-input.js';
import type { TeeOutputWriting } from './tee-output-writing.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { WriteTeeOutput } from './write-tee-output.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes tee calls by resolving data and writing outputs. */
export class TeeHandler implements ToolHandler<TeeInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly outputs: TeeOutputWriting = new WriteTeeOutput();

  private readonly reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly zero: number = ZERO;

  /** Validates input, builds tee data, and writes every target. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TeeInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: string[] = this.aliases.pathsFrom(input) ?? [];
    if (paths.length === this.zero
      && typeof input.content === 'undefined'
      && typeof io.stdin === 'undefined') {
      throw new FsError('tee needs files, content, or stdin.', 'invalid');
    }
    const data: Buf = await this.dataFor(input, io);
    const append: boolean = input.append ?? false;
    await this.outputs.run(
      ctx,
      paths,
      data,
      append,
    );
    return this.results.binary(data, {
      append,
      files: paths,
    });
  }

  private async dataFor(input: Ro<TeeInput>, io: Ro<IO>): Promise<Buffer> {
    if (typeof input.content !== 'undefined') {
      return Buffer.from(input.content, 'utf8');
    }
    if (typeof io.stdin === 'undefined') {
      throw new FsError('tee needs files, content, or stdin.', 'invalid');
    }
    const stdin: Ro<AsyncIterable<Buffer>> = io.stdin;
    return await this.reader.collect(stdin);
  }
}
