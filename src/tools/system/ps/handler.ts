import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { EtcPasswdUserDirectory } from '@/core/process/etc-passwd-user-directory.js';
import { FsError } from '@/core/errors/fs-error.js';
import { JsonFormatting } from '@/tools/system/shared/json-formatting.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ProcessInfo } from '@/core/process/process-info.js';
import { ProcessLister as ProcProcessLister } from '@/core/process/proc/process-lister.js';
import { ProcessReader as ProcProcessReader } from '@/core/process/proc/process-reader.js';
import { StatLineParser as ProcStatLineParser } from '@/core/process/proc/stat-line-parser.js';
import { EntrySorter as PsEntrySorter } from '@/tools/system/ps/entry-sorter.js';
import type { Input as PsInput } from '@/tools/system/ps/input.js';
import type { Row as PsRow } from '@/tools/system/ps/row.js';
import { RowFormatter as PsRowFormatter } from '@/tools/system/ps/row-formatter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const SORT_DEFAULT = 'pid';

const JSON_FORMAT = 'json';

interface PsFilters {
  readonly pids: ReadonlySet<number> | undefined;
  readonly regex: RegExp | undefined;
  readonly uid: number | undefined;
}

/**
 * Executes ps filters, sorting, owner lookup, and result formatting.
 */
export class Handler implements ToolHandler<PsInput> {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly formatter: PsRowFormatter = new PsRowFormatter();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly sorter: PsEntrySorter = new PsEntrySorter();

  /**
   * Joins output lines into newline-terminated text.
   *
   * @param lines The lines input.
   * @returns The resulting value.
   */
  private static joinLines(lines: readonly string[]): string {
    return lines.length > CollectionSizes.empty ? `${lines.join('\n')}\n` : '';
  }

  /**
   * Clamps process rows to the requested limit.
   *
   * @param rows The rows input.
   * @param limit The limit input.
   * @returns The resulting value.
   */
  private static limitRows(rows: readonly ProcessInfo[], limit: number | undefined): ProcessInfo[] {
    if (typeof limit === 'undefined') {
      return [...rows];
    }
    return rows.slice(SequenceIndexes.first, limit);
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<PsInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const users: Ro<EtcPasswdUserDirectory> = new EtcPasswdUserDirectory(ctx.runtime);
    const filters: PsFilters = await this.selectionOptions(input, users);
    const reader = new ProcProcessReader(ctx.runtime, new ProcStatLineParser());
    const lister = new ProcProcessLister(ctx.runtime, reader);
    const rows: ProcessInfo[] = await lister.list(ctx.concurrency, ctx.signal);
    const selected: ProcessInfo[] = rows
      .filter((row: ProcessInfo): boolean => typeof filters.pids === 'undefined' || filters.pids.has(row.pid))
      .filter((row: ProcessInfo): boolean => typeof filters.uid === 'undefined' || row.uid === filters.uid)
      .filter((row: ProcessInfo): boolean => typeof filters.regex === 'undefined' || filters.regex.test(row.command));
    const sorted: ProcessInfo[] = this.sorter.sort(selected, input.sortBy ?? SORT_DEFAULT);
    const limited: ProcessInfo[] = Handler.limitRows(sorted, input.limit);
    const withUsers: PsRow[] = await ctx.tasks.map({
      items: limited,

      /**
       * Handles the mapper operation.
       *
       * @param row The row input.
       * @returns The resulting value.
       */
      mapper: async (row: Ro<ProcessInfo>): Promise<PsRow> => ({
        ...row,
        user: await users.nameForUid(row.uid),
      }),
      signal: ctx.signal,
    });
    return this.formatRows(withUsers, input);
  }

  /**
   * Handles the compile operation.
   *
   * @param pattern The pattern input.
   * @returns The resulting value.
   */
  private compile(pattern: string): RegExp {
    try {
      return new RegExp(pattern, 'u');
    } catch (error: unknown) {
      throw new FsError(`Invalid command regex: ${this.errors.message(error)}`, 'invalid');
    }
  }

  /**
   * Formats the rows.
   *
   * @param rows The rows input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private formatRows(rows: readonly PsRow[], input: Ro<PsInput>): ToolResult {
    if (input.format === JSON_FORMAT) {
      return this.results.text(`${JSON.stringify(
        rows,
        null,
        JsonFormatting.prettyIndent,
      )}\n`, { processes: rows.length });
    }
    const lines: string[] = this.formatter.format(rows, input.noHeader ?? false);
    const text: string = Handler.joinLines(lines);
    return this.results.text(text, { processes: rows.length });
  }

  /**
   * Handles the selection options operation.
   *
   * @param input The input argument.
   * @param users The users input.
   * @returns The resulting value.
   */
  private async selectionOptions(input: Ro<PsInput>, users: Ro<EtcPasswdUserDirectory>): Promise<PsFilters> {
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
