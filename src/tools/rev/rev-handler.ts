import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { IO } from '@/core/contracts/io.js';
import { JoinedResultBuilder } from '@/tools/shared/text/joined-result-builder.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import type { RevInput } from './rev-input.js';
import type { RevLineReversal } from './rev-line-reversal.js';
import { RevLineReverser } from './rev-line-reverser.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import { TextToolHandler } from '@/tools/shared/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';

/** Executes rev calls by reversing every decoded input line. */
export class RevHandler extends TextToolHandler<RevInput> implements ToolHandler<RevInput> {
  private readonly results: TextResultBuilder = new JoinedResultBuilder(new BufferResultFactory());

  private readonly reverser: RevLineReversal = new RevLineReverser(
    new UnicodeTextUtilities(new NamedRegexGroups()),
  );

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
