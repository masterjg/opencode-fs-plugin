import { BlockResultBuilder } from '@/tools/shared/text/block-result.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/tools/shared/text/collected-text-input.js';
import { CollectingTextInputReader } from '@/tools/shared/text/read-text-input.js';
import { CollectingTextLineMapper } from '@/tools/shared/text/map-text-lines.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { IO } from '@/core/contracts/io.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/open-text-input.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TacInput } from './tac-input.js';
import type { TacLineReversal } from './tac-line-reversal.js';
import { TacLineReverser } from './reverse-tac-lines.js';
import type { TextInputCollector } from '@/tools/shared/text/text-input-collector.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import type { TextLineMapper } from '@/tools/shared/text/text-line-mapper.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Executes tac calls by collecting input lines and reversing their order. */
export class TacHandler implements ToolHandler<TacInput> {
  private readonly collector: TextInputCollector;

  private readonly mapper: TextLineMapper = new CollectingTextLineMapper();

  private readonly results: TextResultBuilder = new BlockResultBuilder(new BufferResultFactory());

  private readonly reverser: TacLineReversal = new TacLineReverser();

  private readonly stream: StreamReader;

  public constructor() {
    const stream: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.stream = stream;
    this.collector = new CollectingTextInputReader(
      new SandboxTextInputOpener(
        new PermissionCheckingReadTargetResolver(),
        stream,
      ),
      stream,
    );
  }

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TacInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: readonly string[] = input.paths ?? [];
    const collected: CollectedTextInput = await this.collector.read(
      ctx,
      paths,
      io.stdin,
    );
    const rows: string[] = await this.mapper.map(
      this.stream.lines(this.stream.singleChunk(collected.data)),
      (line: Ro<TextLine>): string => line.text,
    );
    return this.results.build(this.reverser.reverse(rows));
  }
}
