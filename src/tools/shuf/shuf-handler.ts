import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/tools/shared/text/collected-text-input.js';
import { CollectingTextInputReader } from '@/tools/shared/text/read-text-input.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { IO } from '@/core/contracts/io.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/open-text-input.js';
import type { ShufDelimiter } from './shuf-delimiter.js';
import { ShuffleShufLines } from './shuffle-shuf-lines.js';
import type { ShufInput } from './shuf-input.js';
import type { ShufShuffling } from './shuf-shuffling.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputCollector } from '@/tools/shared/text/text-input-collector.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NUL = '\0';
const NEWLINE = '\n';

/** Executes shuf requests by reading records and shuffling them. */
export class ShufHandler implements ToolHandler<ShufInput> {
  private readonly collector: TextInputCollector;

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly shuffler: ShufShuffling = new ShuffleShufLines();

  private readonly zero: number = ZERO;

  public constructor() {
    const reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.collector = new CollectingTextInputReader(
      new SandboxTextInputOpener(new PermissionCheckingReadTargetResolver(), reader),
      reader,
    );
  }

  /** Executes one shuf request and builds delimited output. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<ShufInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const collected: CollectedTextInput = await this.collector.read(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const delimiter: ShufDelimiter = input.zeroTerminated ?? false ? NUL : NEWLINE;
    const rows: string[] = this.shuffler.shuffle(
      collected.data.toString('utf8'),
      delimiter,
      input.headCount,
    );
    const text: string = rows.length > this.zero ? `${rows.join(delimiter)}${delimiter}` : '';
    return this.results.text(text, { lines: rows.length });
  }
}
