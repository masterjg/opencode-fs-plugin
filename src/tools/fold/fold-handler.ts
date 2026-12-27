import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectingTextLineMapper } from '@/tools/shared/text/map-text-lines.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { FoldInput } from './fold-input.js';
import { FoldLineWrapper } from './wrap-fold-line.js';
import type { FoldLineWrapping } from './fold-line-wrapping.js';
import type { IO } from '@/core/contracts/io.js';
import { JoinedResultBuilder } from '@/tools/shared/text/joined-result.js';
import { LineStreamTextInputReader } from '@/tools/shared/text/read-text-input-lines.js';
import type { LineTextInput } from '@/tools/shared/text/line-text-input.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/open-text-input.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import type { TextLineInputReader } from '@/tools/shared/text/text-line-input-reader.js';
import type { TextLineMapper } from '@/tools/shared/text/text-line-mapper.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const DEFAULT_WIDTH = 80;
const NEWLINE = '\n';

/** Executes fold calls by wrapping decoded input lines. */
export class FoldHandler implements ToolHandler<FoldInput> {
  private readonly lines: TextLineInputReader;

  private readonly mapper: TextLineMapper = new CollectingTextLineMapper();

  private readonly results: TextResultBuilder = new JoinedResultBuilder(new BufferResultFactory());

  private readonly wrapper: FoldLineWrapping = new FoldLineWrapper();

  public constructor() {
    const stream: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.lines = new LineStreamTextInputReader(
      new SandboxTextInputOpener(
        new PermissionCheckingReadTargetResolver(),
        stream,
      ),
      stream,
    );
  }

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<FoldInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: readonly string[] = input.paths ?? [];
    const opened: LineTextInput = await this.lines.readLines(
      ctx,
      paths,
      io.stdin,
    );
    const width: number = input.width ?? DEFAULT_WIDTH;
    const spaces: boolean = input.spaces ?? false;
    const rows: string[] = await this.mapper.map(
      opened.stream,
      (line: Ro<TextLine>): readonly string[] => this.wrapper
        .wrap(line.text, width, spaces)
        .map((chunk: string): string => `${chunk}${NEWLINE}`),
    );
    return this.results.build(rows);
  }
}
