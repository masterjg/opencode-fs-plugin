import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectingTextLineMapper } from '@/tools/shared/text/map-text-lines.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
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
import type { TrInput } from './tr-input.js';
import type { TrSetExpansion } from './tr-set.js';
import { TrSetParser } from './parse-tr-set.js';
import type { TrTextTranslation } from './tr-text-translation.js';
import { TrTextTranslator } from './translate-tr-text.js';

import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';

/** Executes tr calls by translating or deleting characters per line. */
export class TrHandler implements ToolHandler<TrInput> {
  private readonly lines: TextLineInputReader;

  private readonly mapper: TextLineMapper = new CollectingTextLineMapper();

  private readonly results: TextResultBuilder = new NewlineResultBuilder(new BufferResultFactory());

  private readonly sets: TrSetExpansion = new TrSetParser();

  private readonly translator: TrTextTranslation;

  public constructor() {
    const text = new UnicodeTextUtilities(new NamedRegexGroups());
    this.translator = new TrTextTranslator(text);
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
    input: Ro<TrInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const source: readonly string[] = input.complement ?? false
      ? this.sets.complement(this.sets.expand(input.set1))
      : this.sets.expand(input.set1);
    const replacement: readonly string[] = typeof input.set2 === 'undefined'
      ? []
      : this.sets.expand(input.set2);
    const paths: readonly string[] = input.paths ?? [];
    const opened: LineTextInput = await this.lines.readLines(
      ctx,
      paths,
      io.stdin,
    );
    const rows: string[] = await this.mapper.map(
      opened.stream,
      (line: Ro<TextLine>): string => this.translator.translate(
        line.text,
        source,
        replacement,
        input,
      ),
    );
    return this.results.build(rows);
  }
}
