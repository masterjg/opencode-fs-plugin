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
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type InputSchemaSpec = `
command:s?
format:l(table|json)?
limit:i?
noHeader:b?
pids:i[]?
sortBy:l(pid|rss|start)?
user:s?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"command":{"description":"Only processes \
whose command line matches this regex.","type":"string"},"format":{"description":"Output format. Default: \
table.","anyOf":[{"const":"table","type":"string"},{"const":"json","type":"string"}]},\
"limit":{"description":"Maximum rows.","minimum":1,"type":"integer"},"noHeader":{"description":"Omit the \
header row.","type":"boolean"},"pids":{"description":"Only these process ids.","type":"array",\
"items":{"minimum":1,"type":"integer"}},"sortBy":{"description":"Sort key. Default: pid.",\
"anyOf":[{"const":"pid","type":"string"},{"const":"rss","type":"string"},{"const":"start",\
"type":"string"}]},"user":{"description":"Only processes owned by this user name or uid.",\
"type":"string"}}}
`);
type RowFilters = { pids: Set<number> | undefined; regex: RegExp | undefined }
  & { uid: number | undefined };
const selectRows = function selectRows(rows: Ro<ProcessInfo[]>, filters: Ro<RowFilters>): ProcessInfo[] {
  return rows
    .filter((row: ProcessInfo): boolean => typeof filters.pids === 'undefined' || filters.pids.has(row.pid))
    .filter((row: ProcessInfo): boolean => typeof filters.uid === 'undefined' || row.uid === filters.uid)
    .filter((row: ProcessInfo): boolean => typeof filters.regex === 'undefined' || filters.regex.test(row.command));
};
const compareRows = function compareRows(
  left: Exclude<Extract<Ro<ProcessInfo>, unknown>, never>,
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
    mk(sortBy, /mc1/u),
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
const PS_META: string = `
{"description":"List processes from /proc with pid, ppid, owner, state, rss and command. Filters by pid, \
user, or command regex; sorts and formats the result.","mutates":false,"name":"ps","pipeable":false}
`;
export const psTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(PS_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<InputSchemaInput>): ToolPromise {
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
]);
