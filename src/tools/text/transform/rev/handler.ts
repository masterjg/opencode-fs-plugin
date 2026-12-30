import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { IO } from '@/core/contracts/io.js';
import { JoinedResultBuilder } from '@/core/text/joined-result-builder.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Input as RevInput } from '@/tools/text/transform/rev/input.js';
import { LineReverser as RevLineReverser } from '@/tools/text/transform/rev/line-reverser.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

/**
 * Executes rev calls by reversing every decoded input line.
 */
export class Handler extends TextToolHandler<RevInput> implements ToolHandler<RevInput> {
  private readonly results: FactoryResultBuilder = new JoinedResultBuilder(new BufferResultFactory());

  private readonly reverser: RevLineReverser = new RevLineReverser(
    new UnicodeTextUtilities(new NamedRegexGroups()),
  );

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
    input: Ro<RevInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const rows: string[] = await this.mapLines(
      ctx,
      { input, io },
      (line: Ro<TextLine>): string => this.reverser.reverse(line),
    );
    return this.results.build(rows);
  }
}
