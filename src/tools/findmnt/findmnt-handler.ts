import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FindmntFilter } from '@/tools/findmnt/findmnt-filter.js';
import type { FindmntFormatter } from '@/tools/findmnt/findmnt-formatter.js';
import type { FindmntInput } from '@/tools/findmnt/findmnt-input.js';
import type { FindmntRow } from '@/tools/findmnt/findmnt-row.js';
import type { FindmntRowFilter } from '@/tools/findmnt/findmnt-row-filter.js';
import { FindmntTableFormatter } from '@/tools/findmnt/findmnt-table-formatter.js';
import { MountInfoLineParser } from '@/tools/shared/mountinfo/mount-info-line-parser.js';
import type { MountInfoParser } from '@/tools/shared/mountinfo/mount-info-parser.js';
import type { MountInfoReader } from '@/tools/shared/mountinfo/mount-info-reader.js';
import { ProcMountInfoReader } from '@/tools/shared/mountinfo/proc-mount-info-reader.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes findmnt requests by reading, filtering, and formatting mounts. */
export class FindmntHandler implements ToolHandler<FindmntInput> {
  private readonly formatter: FindmntFormatter = new FindmntTableFormatter();

  private readonly parser: MountInfoParser = new MountInfoLineParser();

  private readonly reader: MountInfoReader = new ProcMountInfoReader();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly rowsFilter: FindmntRowFilter = new FindmntFilter();

  private readonly zero: number = ZERO;

  /** Executes one findmnt request and returns newline-terminated rows. */
  public async execute(ctx: Ro<RunContext>, input: Ro<FindmntInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const text: string = await this.reader.read(ctx.runtime);
    const rows: FindmntRow[] = this.rowsFilter.filter(this.rowsOf(text), input);
    const lines: string[] = this.lines(rows, input.noHeader ?? false);
    const output: string = lines.length > this.zero ? `${lines.join('\n')}\n` : '';
    return this.results.text(
      output,
      { mounts: rows.length },
      ZERO,
    );
  }

  /** Adds the header line unless suppressed. */
  private lines(rows: readonly FindmntRow[], noHeader: boolean): string[] {
    const formatted: string[] = rows.map((row: Ro<FindmntRow>): string => this.formatter.format(row));
    return noHeader ? formatted : [this.formatter.header(), ...formatted];
  }

  /** Parses non-empty mountinfo lines into rows. */
  private rowsOf(text: string): FindmntRow[] {
    return text.split('\n')
      .filter((line: string): boolean => line.length > this.zero)
      .map((line: string): FindmntRow => this.parser.parse(line));
  }
}
