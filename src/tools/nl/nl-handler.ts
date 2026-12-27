import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/tools/shared/text/collected-text-input.js';
import { CollectingTextInputReader } from '@/tools/shared/text/read-text-input.js';
import { CollectingTextLineMapper } from '@/tools/shared/text/map-text-lines.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { IO } from '@/core/contracts/io.js';
import type { NlInput } from './nl-input.js';
import { NlLineFormatter } from './format-nl-line.js';
import type { NlLineFormatting } from './nl-line-formatting.js';
import { ONE } from '@/core/support/numbers/one.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/open-text-input.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputCollector } from '@/tools/shared/text/text-input-collector.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import type { TextLineMapper } from '@/tools/shared/text/text-line-mapper.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Executes nl calls by numbering decoded input lines. */
export class NlHandler implements ToolHandler<NlInput> {
  private readonly collector: TextInputCollector;

  private readonly formatter: NlLineFormatting = new NlLineFormatter();

  private readonly mapper: TextLineMapper = new CollectingTextLineMapper();

  private readonly one: number = ONE;

  private readonly results: ResultFactory = new BufferResultFactory();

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
    input: Ro<NlInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: readonly string[] = input.paths ?? [];
    const collected: CollectedTextInput = await this.collector.read(
      ctx,
      paths,
      io.stdin,
    );
    let number: number = (input.start ?? this.one) - this.one;
    const rows: string[] = await this.mapper.map(
      this.stream.lines(this.stream.singleChunk(collected.data)),
      (line: Ro<TextLine>): string => {
        const numbered: boolean = this.formatter.shouldNumber(line, input.all ?? false);
        if (numbered) {
          number += this.one;
        }
        return this.formatter.format(
          line,
          number,
          input,
          numbered,
        );
      },
    );
    return this.results.text(rows.join(''), { lines: rows.length });
  }
}
