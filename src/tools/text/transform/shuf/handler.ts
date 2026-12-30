import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/core/text/collected-text-input.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Delimiter as ShufDelimiter } from '@/tools/text/transform/shuf/delimiter.js';
import { ShuffleShufLines } from '@/tools/text/transform/shuf/shuffle-shuf-lines.js';
import type { Input as ShufInput } from '@/tools/text/transform/shuf/input.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const NUL = '\0';

const NEWLINE = '\n';

/**
 * Executes shuf requests by reading records and shuffling them.
 */
export class Handler extends TextToolHandler<ShufInput> implements ToolHandler<ShufInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly shuffler: ShuffleShufLines = new ShuffleShufLines();

  /**
   * Executes one shuf request and builds delimited output.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<ShufInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const delimiter: ShufDelimiter = input.zeroTerminated ?? false ? NUL : NEWLINE;
    const collected: CollectedTextInput = await this.collect(ctx, { input, io });
    const rows: string[] = this.shuffler.shuffle(
      collected.data.toString('utf8'),
      delimiter,
      input.headCount,
    );
    const text: string = rows.length > CollectionSizes.empty ? `${rows.join(delimiter)}${delimiter}` : '';
    return this.results.text(text, { lines: rows.length });
  }
}
