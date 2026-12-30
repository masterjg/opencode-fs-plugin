import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import type { Buf } from '@/core/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Input as TeeInput } from '@/tools/text/transform/tee/input.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { WriteTeeOutput } from '@/tools/text/transform/tee/write-tee-output.js';

/**
 * Executes tee calls by resolving data and writing outputs.
 */
export class Handler extends TextToolHandler<TeeInput> implements ToolHandler<TeeInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly outputs: WriteTeeOutput = new WriteTeeOutput();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Validates input, builds tee data, and writes every target.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TeeInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: string[] = this.aliases.pathsFrom(input) ?? [];
    if (paths.length === CollectionSizes.empty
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

  /**
   * Handles the data for operation.
   *
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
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
