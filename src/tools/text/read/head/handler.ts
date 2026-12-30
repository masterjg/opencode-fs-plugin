import type { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Input as HeadInput } from '@/tools/text/read/head/input.js';
import { RangeSelector as HeadRangeSelector } from '@/tools/text/read/head/range-selector.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import type { ReadTargetResolver } from '@/core/sandbox/targets/read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Executes head calls over resolved files or stdin.
 */
export class Handler extends TextToolHandler<HeadInput> implements ToolHandler<HeadInput> {
  private readonly resolver: ReadTargetResolver = this.inputs.resolver;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly selector: HeadRangeSelector = new HeadRangeSelector(this.inputs.stream);

  private readonly stream: BufferedStreamReader = this.inputs.stream;

  /**
   * Handles the needs header operation.
   *
   * @param count The count input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static needsHeader(count: number, input: Ro<HeadInput>): boolean {
    if (input.quiet ?? false) {
      return false;
    }
    return count > CollectionSizes.single || (input.verbose ?? false);
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<HeadInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    this.selector.assertOptions(input);
    const paths: readonly string[] = input.paths ?? [];
    const targets: InputTarget[] = await this.resolver.resolve(ctx, paths);
    const output: Buffer[] = await this.readTargets(
      ctx,
      targets,
      input,
      io,
    );
    const rendered: string = Buffer.concat(output).toString('utf8');
    return this.results.text(rendered, { paths });
  }

  /**
   * Reads the targets.
   *
   * @param ctx The ctx input.
   * @param targets The targets input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  private async readTargets(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    input: Ro<HeadInput>,
    io: Ro<IO>,
  ): Promise<Buffer[]> {
    if (targets.length === CollectionSizes.empty) {
      const stream: Ro<AsyncIterable<Buffer>> = this.stream.inputStream([], io.stdin);
      return [await this.selector.select(stream, input)];
    }
    const header: boolean = Handler.needsHeader(targets.length, input);

    /**
     * Selects the configured value.
     *
     * @param stream The stream input.
     * @returns The resulting value.
     */
    const select = async (stream: Ro<AsyncIterable<Buffer>>): Promise<Buffer> => await this.selector.select(
      stream,
      input,
    );
    return await this.mapTargetData(
      ctx,
      targets,
      header,
      select,
    );
  }
}
