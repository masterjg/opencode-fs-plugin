import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Input as CutInput } from '@/tools/text/transform/cut/input.js';
import { LineSelector as CutLineSelector } from '@/tools/text/transform/cut/line-selector.js';
import type { Mode as CutMode } from '@/tools/text/transform/cut/mode.js';
import type { Range as CutRange } from '@/tools/text/transform/cut/range.js';
import { RangeParser as CutRangeParser } from '@/tools/text/transform/cut/range-parser.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NewlineResultBuilder } from '@/core/text/newline-result-builder.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

interface CutSelection {
  readonly mode: CutMode;
  readonly spec: string;
}

/**
 * Executes cut calls over files or stdin with field, char, or byte modes.
 */
export class Handler extends TextToolHandler<CutInput> implements ToolHandler<CutInput> {
  private readonly parser: CutRangeParser = new CutRangeParser(new NamedRegexGroups());

  private readonly results: FactoryResultBuilder = new NewlineResultBuilder(new BufferResultFactory());

  private readonly selector: CutLineSelector = new CutLineSelector(
    new UnicodeTextUtilities(new NamedRegexGroups()),
  );

  /**
   * Selects the mode.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static selectMode(input: Ro<CutInput>): CutSelection {
    const selections: CutSelection[] = [];
    if (typeof input.fields !== 'undefined') {
      selections.push({ mode: 'fields', spec: input.fields });
    }
    if (typeof input.characters !== 'undefined') {
      selections.push({ mode: 'chars', spec: input.characters });
    }
    if (typeof input.bytes !== 'undefined') {
      selections.push({ mode: 'bytes', spec: input.bytes });
    }
    const [selection] = selections;
    if (typeof selection === 'undefined') {
      throw new FsError('cut requires fields, characters, or bytes.', 'invalid');
    }
    if (selections.length > CollectionSizes.single) {
      throw new FsError('cut accepts only one of fields, characters, or bytes.', 'invalid');
    }
    return selection;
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
    input: Ro<CutInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const selection: CutSelection = Handler.selectMode(input);
    const ranges: CutRange[] = this.parser.parse(selection.spec);
    const rows: string[] = await this.mapLines(
      ctx,
      { input, io },
      (line: Ro<TextLine>): string | readonly string[] => this.selector.cutLine(
        line,
        selection.mode,
        ranges,
        input,
      ),
    );
    return this.results.build(rows);
  }
}
