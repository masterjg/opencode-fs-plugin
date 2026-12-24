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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImNvbW1hbmQiOnsiZGVz
  Y3JpcHRpb24iOiJPbmx5IHByb2Nlc3NlcyB3aG9zZSBjb21tYW5kIGxpbmUgbWF0Y2hlcyB0aGlzIHJlZ2V4LiIsInR5cGUiOiJz
  dHJpbmcifSwiZm9ybWF0Ijp7ImRlc2NyaXB0aW9uIjoiT3V0cHV0IGZvcm1hdC4gRGVmYXVsdDogdGFibGUuIiwiYW55T2YiOlt7
  ImNvbnN0IjoidGFibGUiLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6Impzb24iLCJ0eXBlIjoic3RyaW5nIn1dfSwibGltaXQi
  OnsiZGVzY3JpcHRpb24iOiJNYXhpbXVtIHJvd3MuIiwibWluaW11bSI6MSwidHlwZSI6ImludGVnZXIifSwibm9IZWFkZXIiOnsi
  ZGVzY3JpcHRpb24iOiJPbWl0IHRoZSBoZWFkZXIgcm93LiIsInR5cGUiOiJib29sZWFuIn0sInBpZHMiOnsiZGVzY3JpcHRpb24i
  OiJPbmx5IHRoZXNlIHByb2Nlc3MgaWRzLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbmltdW0iOjEsInR5cGUiOiJpbnRl
  Z2VyIn19LCJzb3J0QnkiOnsiZGVzY3JpcHRpb24iOiJTb3J0IGtleS4gRGVmYXVsdDogcGlkLiIsImFueU9mIjpbeyJjb25zdCI6
  InBpZCIsInR5cGUiOiJzdHJpbmcifSx7ImNvbnN0IjoicnNzIiwidHlwZSI6InN0cmluZyJ9LHsiY29uc3QiOiJzdGFydCIsInR5
  cGUiOiJzdHJpbmcifV19LCJ1c2VyIjp7ImRlc2NyaXB0aW9uIjoiT25seSBwcm9jZXNzZXMgb3duZWQgYnkgdGhpcyB1c2VyIG5h
  bWUgb3IgdWlkLiIsInR5cGUiOiJzdHJpbmcifX19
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
  eyJkZXNjcmlwdGlvbiI6Ikxpc3QgcHJvY2Vzc2VzIGZyb20gL3Byb2Mgd2l0aCBwaWQsIHBwaWQsIG93bmVyLCBzdGF0ZSwgcnNz
  IGFuZCBjb21tYW5kLiBGaWx0ZXJzIGJ5IHBpZCwgdXNlciwgb3IgY29tbWFuZCByZWdleDsgc29ydHMgYW5kIGZvcm1hdHMgdGhl
  IHJlc3VsdC4iLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6InBzIiwicGlwZWFibGUiOmZhbHNlfQ==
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
