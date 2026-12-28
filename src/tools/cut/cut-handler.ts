import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CutInput } from './cut-input.js';
import { CutLineSelector } from './cut-line-selector.js';
import type { CutMode } from './cut-mode.js';
import type { CutRange } from './cut-range.js';
import { CutRangeParser } from './cut-range-parser.js';
import type { CutRangeParsing } from './cut-range-parsing.js';
import type { CutRangeSelecting } from './cut-range-selecting.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NewlineResultBuilder } from '@/tools/shared/text/newline-result-builder.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import { TextToolHandler } from '@/tools/shared/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';

interface CutSelection {
  readonly mode: CutMode;
  readonly spec: string;
}

/** Executes cut calls over files or stdin with field, char, or byte modes. */
export class CutHandler extends TextToolHandler<CutInput> implements ToolHandler<CutInput> {
  private readonly parser: CutRangeParsing = new CutRangeParser(new NamedRegexGroups());

  private readonly results: TextResultBuilder = new NewlineResultBuilder(new BufferResultFactory());

  private readonly selector: CutRangeSelecting = new CutLineSelector(
    new UnicodeTextUtilities(new NamedRegexGroups()),
  );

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
    const rows: string[] = await this.mapLines(
      ctx,
      { input, io },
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
