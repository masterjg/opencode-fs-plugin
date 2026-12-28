import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TeeInput } from './tee-input.js';
import type { TeeOutputWriting } from './tee-output-writing.js';
import { TextToolHandler } from '@/tools/shared/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { WriteTeeOutput } from './write-tee-output.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes tee calls by resolving data and writing outputs. */
export class TeeHandler extends TextToolHandler<TeeInput> implements ToolHandler<TeeInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly outputs: TeeOutputWriting = new WriteTeeOutput();

  private readonly results: ResultFactory = new BufferResultFactory();

  /** Validates input, builds tee data, and writes every target. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TeeInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: string[] = this.aliases.pathsFrom(input) ?? [];
    if (paths.length === ZERO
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
    return await this.inputs.stream.collect(stdin);
  }
}
