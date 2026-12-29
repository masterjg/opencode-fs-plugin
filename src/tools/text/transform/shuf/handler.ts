import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/core/text/collected-text-input.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Delimiter as ShufDelimiter } from './delimiter.js';
import { ShuffleShufLines } from './shuffle-shuf-lines.js';
import type { Input as ShufInput } from './input.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const NUL = '\0';
const NEWLINE = '\n';

/** Executes shuf requests by reading records and shuffling them. */
export class Handler extends TextToolHandler<ShufInput> implements ToolHandler<ShufInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly shuffler: ShuffleShufLines = new ShuffleShufLines();

  private readonly zero: number = Digits.zero;

  /** Executes one shuf request and builds delimited output. */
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
    const text: string = rows.length > this.zero ? `${rows.join(delimiter)}${delimiter}` : '';
    return this.results.text(text, { lines: rows.length });
  }
}
