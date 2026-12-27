import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectingTextLineMapper } from '@/tools/shared/text/map-text-lines.js';
import type { CutInput } from './cut-input.js';
import { CutLineSelector } from './select-cut-range.js';
import type { CutMode } from './cut-mode.js';
import type { CutRange } from './cut-range.js';
import { CutRangeParser } from './parse-cut-ranges.js';
import type { CutRangeParsing } from './cut-range-parsing.js';
import type { CutRangeSelecting } from './cut-range-selecting.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import { LineStreamTextInputReader } from '@/tools/shared/text/read-text-input-lines.js';
import type { LineTextInput } from '@/tools/shared/text/line-text-input.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NewlineResultBuilder } from '@/tools/shared/text/newline-result.js';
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
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';

interface CutSelection {
  readonly mode: CutMode;
  readonly spec: string;
}

/** Executes cut calls over files or stdin with field, char, or byte modes. */
export class CutHandler implements ToolHandler<CutInput> {
  private readonly lines: TextLineInputReader;

  private readonly mapper: TextLineMapper = new CollectingTextLineMapper();

  private readonly parser: CutRangeParsing;

  private readonly results: TextResultBuilder = new NewlineResultBuilder(new BufferResultFactory());

  private readonly selector: CutRangeSelecting;

  public constructor() {
    const text = new UnicodeTextUtilities(new NamedRegexGroups());
    this.parser = new CutRangeParser(new NamedRegexGroups());
    this.selector = new CutLineSelector(text);
    const stream: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.lines = new LineStreamTextInputReader(
      new SandboxTextInputOpener(
        new PermissionCheckingReadTargetResolver(),
        stream,
      ),
      stream,
    );
  }

  private static selectMode(input: Ro<CutInput>): CutSelection {
    if (typeof input.fields !== 'undefined') {
      return { mode: 'fields', spec: input.fields };
    }
    if (typeof input.characters !== 'undefined') {
      return { mode: 'chars', spec: input.characters };
    }
    if (typeof input.bytes !== 'undefined') {
      return { mode: 'bytes', spec: input.bytes };
    }
    throw new FsError('cut requires fields, characters, or bytes.', 'invalid');
  }

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<CutInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const selection: CutSelection = CutHandler.selectMode(input);
    const ranges: CutRange[] = this.parser.parse(selection.spec);
    const paths: readonly string[] = input.paths ?? [];
    const opened: LineTextInput = await this.lines.readLines(
      ctx,
      paths,
      io.stdin,
    );
    const rows: string[] = await this.mapper.map(
      opened.stream,
      (line: Ro<TextLine>): string => this.selector.cutLine(
        line,
        selection.mode,
        ranges,
        input,
      ),
    );
    return this.results.build(rows);
  }
}
