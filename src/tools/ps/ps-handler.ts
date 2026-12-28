import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { EtcPasswdUserDirectory } from '@/tools/shared/process/etc-passwd-user-directory.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { ProcessInfo } from '@/tools/shared/process/process-info.js';
import { ProcProcessLister } from '@/tools/shared/process/proc-process-lister.js';
import { ProcProcessReader } from '@/tools/shared/process/proc-process-reader.js';
import { ProcStatLineParser } from '@/tools/shared/process/proc-stat-line-parser.js';
import { PsEntrySorter } from '@/tools/ps/ps-entry-sorter.js';
import type { PsInput } from '@/tools/ps/ps-input.js';
import type { PsRow } from '@/tools/ps/ps-row.js';
import { PsRowFormatter } from '@/tools/ps/ps-row-formatter.js';
import type { PsRowSorter } from '@/tools/ps/ps-row-sorter.js';
import type { PsTableFormatter } from '@/tools/ps/ps-table-formatter.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { TWO } from '@/core/support/numbers/two.js';
import type { UserLookup } from '@/tools/shared/process/user-lookup.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const SORT_DEFAULT = 'pid';
const JSON_FORMAT = 'json';

interface PsFilters {
  readonly pids: ReadonlySet<number> | undefined;
  readonly regex: RegExp | undefined;
  readonly uid: number | undefined;
}

/** Executes ps filters, sorting, owner lookup, and result formatting. */
export class PsHandler implements ToolHandler<PsInput> {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly formatter: Ro<PsTableFormatter> = new PsRowFormatter();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly sorter: Ro<PsRowSorter> = new PsEntrySorter();

  /** Joins output lines into newline-terminated text. */
  private static joinLines(lines: readonly string[]): string {
    return lines.length > ZERO ? `${lines.join('\n')}\n` : '';
  }

  /** Clamps process rows to the requested limit. */
  private static limitRows(rows: readonly ProcessInfo[], limit: number | undefined): ProcessInfo[] {
    if (typeof limit === 'undefined') {
      return [...rows];
    }
    return rows.slice(ZERO, limit);
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<PsInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const users: UserLookup = new EtcPasswdUserDirectory(ctx.runtime);
    const filters: PsFilters = await this.selectionOptions(input, users);
    const reader = new ProcProcessReader(ctx.runtime, new ProcStatLineParser());
    const lister = new ProcProcessLister(ctx.runtime, reader);
    const rows: ProcessInfo[] = await lister.list(ctx.concurrency, ctx.signal);
    const selected: ProcessInfo[] = rows
      .filter((row: ProcessInfo): boolean => typeof filters.pids === 'undefined' || filters.pids.has(row.pid))
      .filter((row: ProcessInfo): boolean => typeof filters.uid === 'undefined' || row.uid === filters.uid)
      .filter((row: ProcessInfo): boolean => typeof filters.regex === 'undefined' || filters.regex.test(row.command));
    const sorted: ProcessInfo[] = this.sorter.sort(selected, input.sortBy ?? SORT_DEFAULT);
    const limited: ProcessInfo[] = PsHandler.limitRows(sorted, input.limit);
    const withUsers: PsRow[] = await ctx.tasks.map({
      items: limited,
      mapper: async (row: Ro<ProcessInfo>): Promise<PsRow> => ({
        ...row,
        user: await users.nameForUid(row.uid),
      }),
      signal: ctx.signal,
    });
    return this.formatRows(withUsers, input);
  }

  private compile(pattern: string): RegExp {
    try {
      return new RegExp(pattern, 'u');
    } catch (error: unknown) {
      throw new FsError(`Invalid command regex: ${this.errors.message(error)}`, 'invalid');
    }
  }

  private formatRows(rows: readonly PsRow[], input: Ro<PsInput>): ToolResult {
    if (input.format === JSON_FORMAT) {
      return this.results.text(`${JSON.stringify(
        rows,
        null,
        TWO,
      )}\n`, { processes: rows.length });
    }
    const lines: string[] = this.formatter.format(rows, input.noHeader ?? false);
    const text: string = PsHandler.joinLines(lines);
    return this.results.text(text, { processes: rows.length });
  }

  private async selectionOptions(input: Ro<PsInput>, users: Ro<UserLookup>): Promise<PsFilters> {
    const pids: ReadonlySet<number> | undefined = typeof input.pids === 'undefined'
      ? NO_VALUE
      : new Set(input.pids);
    const regex: RegExp | undefined = typeof input.command === 'undefined'
      ? NO_VALUE
      : this.compile(input.command);
    const uid: number | undefined = typeof input.user === 'undefined'
      ? NO_VALUE
      : await users.uidFor(input.user);
    return {
      pids,
      regex,
      uid,
    };
  }
}
