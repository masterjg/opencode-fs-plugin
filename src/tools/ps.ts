import { errorMessage, FsError } from '../core/errors.js';
import {
  FOUR,
  ONE,
  SIX,
  TEN,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { listProcesses, type ProcessInfo } from '../core/procfs.js';
import { lookupUser, resolveUid } from '../core/fsutil.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TInteger,
  TLiteral,
  TObject,
  TOptional,
  TString,
  TUnion,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { NO_VALUE } from '../core/absent.js';
import { typebox } from '../core/typebox.js';
const inputSchema: TObject<{
  command: TOptional<TString>;
  format: TOptional<TUnion<[TLiteral<'table'>, TLiteral<'json'>]>>;
  limit: TOptional<TInteger>;
  noHeader: TOptional<TBoolean>;
  pids: TOptional<TArray<TInteger>>;
  sortBy: TOptional<TUnion<[
    TLiteral<'pid'>,
    TLiteral<'rss'>,
    TLiteral<'start'>,
  ]>>;
  user: TOptional<TString>;
}> = typebox.object(
  {
    command: typebox.optional(typebox.string({ description: 'Only processes whose command line matches this regex.' })),
    format: typebox.optional(
      typebox.union([typebox.literal('table'), typebox.literal('json')], {
        description: 'Output format. Default: table.',
      }),
    ),
    limit: typebox.optional(typebox.integer({ description: 'Maximum rows.', minimum: ONE })),
    noHeader: typebox.optional(typebox.boolean({ description: 'Omit the header row.' })),
    pids: typebox.optional(
      typebox.array(typebox.integer({ minimum: ONE }), { description: 'Only these process ids.' }),
    ),
    sortBy: typebox.optional(
      typebox.union([
        typebox.literal('pid'),
        typebox.literal('rss'),
        typebox.literal('start'),
      ], {
        description: 'Sort key. Default: pid.',
      }),
    ),
    user: typebox.optional(typebox.string({ description: 'Only processes owned by this user name or uid.' })),
  },
  { additionalProperties: false },
);
interface ProcessRow {
  comm: string;
  command: string;
  pid: number;
  ppid: number;
  rssBytes: number;
  startTime: number;
  state: string;
  threads: number;
  uid: number;
  user: string;
}
interface RowFilters {
  pids: Set<number> | undefined;
  regex: RegExp | undefined;
  uid: number | undefined;
}

/** Apply the pid, owner and command filters. @param rows - Process table. @param filters - Active filters. @returns Matching rows. */
const selectRows = function selectRows(
  rows: DeepReadonly<ProcessInfo[]>,
  filters: DeepReadonly<RowFilters>,
): ProcessInfo[] {
  return rows
    .filter((row: ProcessInfo): boolean => typeof filters.pids === 'undefined' || filters.pids.has(row.pid))
    .filter((row: ProcessInfo): boolean => typeof filters.uid === 'undefined' || row.uid === filters.uid)
    .filter((row: ProcessInfo): boolean => typeof filters.regex === 'undefined' || filters.regex.test(row.command));
};

/** Sort rows by the requested key. @param rows - Process rows. @param sortBy - Sort key. @returns Sorted rows. */
const compareRows = function compareRows(
  left: DeepReadonly<ProcessInfo>,
  right: DeepReadonly<ProcessInfo>,
  sortBy: 'start' | 'pid' | 'rss',
): number {
  if (sortBy === 'rss') {
    return right.rssBytes - left.rssBytes;
  }
  if (sortBy === 'start') {
    return left.startTime - right.startTime;
  }
  return left.pid - right.pid;
};
const sortRows = function sortRows(rows: DeepReadonly<ProcessInfo[]>, sortBy: 'start' | 'pid' | 'rss'): ProcessInfo[] {
  const sorted: ProcessInfo[] = rows.map((row: DeepReadonly<ProcessInfo>): ProcessInfo => ({ ...row }));
  return sorted.sort((left: ProcessInfo, right: ProcessInfo): number => compareRows(
    left,
    right,
    sortBy,
  ));
};

/** Attach the resolved user name to every row. @param rows - Process rows. @returns Rows with owner names. */
const withOwners = async function withOwners(rows: DeepReadonly<ProcessInfo[]>): Promise<ProcessRow[]> {
  return await Promise.all(
    rows.map(async (row: ProcessInfo): Promise<ProcessRow> => ({ ...row, user: await lookupUser(row.uid) })),
  );
};

/** Render the JSON report. @param rows - Process rows. @returns Command result. */
const jsonResult = function jsonResult(rows: DeepReadonly<ProcessRow[]>): ToolResult {
  return textResult(`${JSON.stringify(
    rows,
    null,
    TWO,
  )}\n`, { processes: rows.length });
};

/** Render the table report. @param rows - Process rows. @param noHeader - Whether the header row is omitted. @returns Command result. */
const tableResult = function tableResult(rows: DeepReadonly<ProcessRow[]>, noHeader: boolean): ToolResult {
  const table: string[] = rows.map((row: DeepReadonly<ProcessRow>): string =>
    [
      String(row.pid).padStart(SIX),
      String(row.ppid).padStart(SIX),
      row.user.padEnd(TEN),
      row.state.padEnd(FOUR),
      String(row.rssBytes).padStart(TEN),
      row.command,
    ].join(' '));
  const header: string = [
    'PID'.padStart(SIX),
    'PPID'.padStart(SIX),
    'USER'.padEnd(TEN),
    'STAT'.padEnd(FOUR),
    'RSS'.padStart(TEN),
    'COMMAND',
  ].join(' ');
  const lines: string[] = noHeader ? table : [header, ...table];
  return textResult(lines.length > ZERO ? `${lines.join('\n')}\n` : '', { processes: rows.length });
};

/** @param pattern - @returns */
const compile = function compile(pattern: string): RegExp {
  try {
    return new RegExp(pattern, 'u');
  } catch (error: unknown) {
    throw new FsError(`Invalid command regex: ${errorMessage(error)}`, 'invalid');
  }
};
interface SelectionOptions {
  readonly pids: DeepReadonly<Set<number>> | undefined;
  readonly regex: RegExp | undefined;
  readonly uid: number | undefined;
}

const selectionOptions = async function selectionOptions(
  input: DeepReadonly<Static<typeof inputSchema>>,
): Promise<SelectionOptions> {
  const uid: number | undefined = typeof input.user === 'undefined' ? NO_VALUE : await resolveUid(input.user);
  const regex: RegExp | undefined = typeof input.command === 'undefined' ? NO_VALUE : compile(input.command);
  const pids: Set<number> | undefined = typeof input.pids === 'undefined' ? NO_VALUE : new Set(input.pids);
  return {
    pids,
    regex,
    uid,
  };
};

const limitRows = function limitRows(rows: DeepReadonly<ProcessInfo[]>, limit: number | undefined): ProcessInfo[] {
  return typeof limit === 'undefined' ? [...rows] : rows.slice(ZERO, limit);
};

export const psTool: ToolSpec<Static<typeof inputSchema>> = {
  description:
    'List processes from /proc with pid, ppid, owner, state, rss and command. Filters by pid, user, or command regex; sorts and formats the result.',
  mutates: false,
  name: 'ps',
  pipeable: false,
  async run(ctx: DeepReadonly<RunContext>, input: DeepReadonly<Static<typeof inputSchema>>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const options: SelectionOptions = await selectionOptions(input);
    const rows: ProcessInfo[] = await listProcesses(ctx.concurrency, ctx.signal);
    const selected: ProcessInfo[] = selectRows(rows, options);
    const sorted: ProcessInfo[] = sortRows(selected, input.sortBy ?? 'pid');
    const withUser: ProcessRow[] = await withOwners(limitRows(sorted, input.limit));
    if (input.format === 'json') {
      return jsonResult(withUser);
    }
    return tableResult(withUser, input.noHeader ?? false);
  },
  schema: inputSchema,
};
