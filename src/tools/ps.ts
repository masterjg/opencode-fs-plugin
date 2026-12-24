import type {
  Ctx,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import { errorMessage, FsError } from '../core/errors.js';
import {
  jsonResult,
  type ProcessRow,
  tableResult,
} from './ps-format.js';
import { listProcesses, type ProcessInfo } from '../core/procfs.js';
import { lookupUser, resolveUid } from '../core/fsutil.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaLiteral,
  schemaObject,
  schemaOptional,
  schemaString,
  schemaUnion,
} from '../core/schema-builder.js';
import { NO_VALUE } from '../core/absent.js';
import { readOnlyTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    command: schemaOptional(
      schemaString({ description: 'Only processes whose command line matches this regex.' }),
    ),
    format: schemaOptional(
      schemaUnion(
        [schemaLiteral('table'), schemaLiteral('json')],
        { description: 'Output format. Default: table.' },
      ),
    ),
    limit: schemaOptional(schemaInteger({ description: 'Maximum rows.', minimum: ONE })),
    noHeader: schemaOptional(schemaBoolean({ description: 'Omit the header row.' })),
    pids: schemaOptional(
      schemaArray(schemaInteger({ minimum: ONE }), { description: 'Only these process ids.' }),
    ),
    sortBy: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('pid'),
          schemaLiteral('rss'),
          schemaLiteral('start'),
        ],
        { description: 'Sort key. Default: pid.' },
      ),
    ),
    user: schemaOptional(schemaString({ description: 'Only processes owned by this user name or uid.' })),
  },
  { additionalProperties: false },
);
type RowFilters = { pids: Set<number> | undefined; regex: RegExp | undefined }
  & { uid: number | undefined };
const selectRows = function selectRows(rows: Ro<ProcessInfo[]>, filters: Ro<RowFilters>): ProcessInfo[] {
  return rows
    .filter((row: ProcessInfo): boolean => typeof filters.pids === 'undefined' || filters.pids.has(row.pid))
    .filter((row: ProcessInfo): boolean => typeof filters.uid === 'undefined' || row.uid === filters.uid)
    .filter((row: ProcessInfo): boolean => typeof filters.regex === 'undefined' || filters.regex.test(row.command));
};
const compareRows = function compareRows(
  left: Ro<ProcessInfo>,
  right: Ro<ProcessInfo>,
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
const sortRows = function sortRows(rows: Ro<ProcessInfo[]>, sortBy: 'start' | 'pid' | 'rss'): ProcessInfo[] {
  const sorted: ProcessInfo[] = rows.map((row: Ro<ProcessInfo>): ProcessInfo => ({ ...row }));
  return sorted.sort((left: ProcessInfo, right: ProcessInfo): number => compareRows(
    left,
    right,
    sortBy,
  ));
};
const withOwners = async function withOwners(rows: Ro<ProcessInfo[]>): Promise<ProcessRow[]> {
  return await Promise.all(
    rows.map(async (row: ProcessInfo): Promise<ProcessRow> => ({ ...row, user: await lookupUser(row.uid) })),
  );
};
const compile = function compile(pattern: string): RegExp {
  try {
    return new RegExp(pattern, 'u');
  } catch (error: unknown) {
    throw new FsError(`Invalid command regex: ${errorMessage(error)}`, 'invalid');
  }
};
type SelectionOptions = { readonly pids: Ro<Set<number>> | undefined; readonly regex: RegExp | undefined }
  & { readonly uid: number | undefined };
const selectionOptions = async function selectionOptions(input: Ro<InputSchemaInput>): Promise<SelectionOptions> {
  const uid: number | undefined = typeof input.user === 'undefined' ? NO_VALUE : await resolveUid(input.user);
  const regex: RegExp | undefined = typeof input.command === 'undefined' ? NO_VALUE : compile(input.command);
  const pids: Set<number> | undefined = typeof input.pids === 'undefined' ? NO_VALUE : new Set(input.pids);
  return { ...{ pids, regex }, ...{ uid } };
};
const limitRows = function limitRows(rows: Ro<ProcessInfo[]>, limit: number | undefined): ProcessInfo[] {
  return typeof limit === 'undefined' ? [...rows] : rows.slice(ZERO, limit);
};
const runPs = async function runPs(ctx: Ctx, input: Ro<InputSchemaInput>): ToolPromise {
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
};
export const psTool: ToolSpec<InputSchemaInput> = readOnlyTool<InputSchemaInput>(
  'ps',
  'List processes from /proc with pid, ppid, owner, state, rss and command. Filters by pid, user, or '
  + 'command regex; sorts and formats the result.',
  [inputSchema, runPs],
);
