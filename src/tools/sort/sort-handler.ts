import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CompareSortValues } from './compare-sort-values.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { IO } from '@/core/contracts/io.js';
import type { OpenedTextInput } from '@/tools/shared/text/opened-text-input.js';
import { ParseSortKey } from './parse-sort-key.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/permission-checking-read-target-resolver.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/sandbox-text-input-opener.js';
import { SortComparator } from './sort-comparator.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key-spec.js';
import { SortOrder } from './sort-order.js';
import type { SortOrdering } from './sort-ordering.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputOpener } from '@/tools/shared/text/text-input-opener.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const NUL = '\0';
const NEWLINE = '\n';

/** Executes sort requests by reading, ordering, and checking records. */
export class SortHandler implements ToolHandler<SortInput> {
  private readonly opener: TextInputOpener;

  private readonly order: SortOrdering;

  private readonly reader: StreamReader;

  private readonly results: ResultFactory = new BufferResultFactory();

  public constructor() {
    this.reader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.opener = new SandboxTextInputOpener(new PermissionCheckingReadTargetResolver(), this.reader);
    this.order = new SortOrder({
      comparator: new SortComparator(),
      keyParser: new ParseSortKey(),
      results: this.results,
      values: new CompareSortValues(),
    });
  }

  private static checkRequested(input: Ro<SortInput>): boolean {
    return (input.check ?? false) || (input.checkQuiet ?? false);
  }

  private static renderRows(rows: readonly string[], separator: string): string {
    const rendered: string[] = rows.map((record: string): string => `${record}${separator}`);
    return rendered.join('');
  }

  /** Executes one sort request and returns sorted or checked output. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<SortInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const keys: SortKeySpec[] | undefined = this.order.parseKeys(input);
    const opened: OpenedTextInput = await this.opener.open(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const separator: string = input.zeroTerminated ?? false ? NUL : NEWLINE;
    const rows: string[] = await this.order.readRecords(opened.stream, separator);
    if (SortHandler.checkRequested(input)) {
      return this.order.checkRows(
        rows,
        input,
        keys,
      );
    }
    const result: string[] = this.order.sortedRows(
      rows,
      input,
      keys,
    );
    return this.results.text(SortHandler.renderRows(result, separator), { lines: result.length });
  }
}
