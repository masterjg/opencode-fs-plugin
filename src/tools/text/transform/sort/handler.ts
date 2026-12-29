import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CompareSortValues } from './compare-sort-values.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { IO } from '@/core/contracts/io.js';
import type { OpenedTextInput } from '@/core/text/opened-text-input.js';
import { ParseSortKey } from './parse-sort-key.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';

import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/core/text/sandbox-text-input-opener.js';
import { Comparator as SortComparator } from './comparator.js';
import type { Input as SortInput } from './input.js';
import type { KeySpec as SortKeySpec } from './key-spec.js';
import { Order as SortOrder } from './order.js';

import type { Opener as TextInputOpener } from '@/core/text/input/opener.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const NUL = '\0';
const NEWLINE = '\n';

/** Executes sort requests by reading, ordering, and checking records. */
export class Handler implements ToolHandler<SortInput> {
  private readonly opener: TextInputOpener;

  private readonly order: SortOrder;

  private readonly reader: BufferedStreamReader;

  private readonly results: BufferResultFactory = new BufferResultFactory();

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
    if (Handler.checkRequested(input)) {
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
    return this.results.text(Handler.renderRows(result, separator), { lines: result.length });
  }
}
