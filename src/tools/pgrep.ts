import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { errorMessage, FsError } from '../core/errors.js';
import { listProcesses, type ProcessInfo } from '../core/procfs.js';
import { ONE, ZERO } from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { resolveUid } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
count:b?
delimiter:s?
full:b?
ignoreCase:b?
newest:b?
oldest:b?
pattern:s
user:s?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJwYXR0ZXJuIl0sInByb3Bl
  cnRpZXMiOnsiY291bnQiOnsiZGVzY3JpcHRpb24iOiJQcmludCBvbmx5IHRoZSBtYXRjaCBjb3VudC4iLCJ0eXBlIjoiYm9vbGVh
  biJ9LCJkZWxpbWl0ZXIiOnsiZGVzY3JpcHRpb24iOiJTZXBhcmF0b3IgYmV0d2VlbiBwaWRzLiBEZWZhdWx0OiBuZXdsaW5lLiIs
  InR5cGUiOiJzdHJpbmcifSwiZnVsbCI6eyJkZXNjcmlwdGlvbiI6Ik1hdGNoIHRoZSBmdWxsIGNvbW1hbmQgbGluZSBpbnN0ZWFk
  IG9mIHRoZSBuYW1lLiIsInR5cGUiOiJib29sZWFuIn0sImlnbm9yZUNhc2UiOnsiZGVzY3JpcHRpb24iOiJDYXNlLWluc2Vuc2l0
  aXZlIG1hdGNoLiIsInR5cGUiOiJib29sZWFuIn0sIm5ld2VzdCI6eyJkZXNjcmlwdGlvbiI6IlJldHVybiBvbmx5IHRoZSBuZXdl
  c3QgbWF0Y2guIiwidHlwZSI6ImJvb2xlYW4ifSwib2xkZXN0Ijp7ImRlc2NyaXB0aW9uIjoiUmV0dXJuIG9ubHkgdGhlIG9sZGVz
  dCBtYXRjaC4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJwYXR0ZXJuIjp7ImRlc2NyaXB0aW9uIjoiUHJvY2VzcyBuYW1lIG9yIGNvbW1h
  bmQtbGluZSByZWdleC4iLCJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifSwidXNlciI6eyJkZXNjcmlwdGlvbiI6Ik9ubHkg
  cHJvY2Vzc2VzIG93bmVkIGJ5IHRoaXMgdXNlciBuYW1lIG9yIHVpZC4iLCJ0eXBlIjoic3RyaW5nIn19fQ==
`);
type MatchOptions = { full: boolean; newest: boolean }
  & { oldest: boolean; regex: RegExp }
  & { uid: number | undefined };
const compilePattern = (pattern: string, ignoreCase: boolean): RegExp => {
  try {
    return new RegExp(pattern, ignoreCase ? 'i' : '');
  } catch (error: unknown) {
    throw new FsError(`Invalid pattern: ${errorMessage(error)}`, 'invalid');
  }
};
const selectMatches = (rows: Ro<ProcessInfo[]>, options: Ro<MatchOptions>): ProcessInfo[] => {
  const found: ProcessInfo[] = rows
    .filter((row: ProcessInfo): boolean => typeof options.uid === 'undefined' || row.uid === options.uid)
    .filter((row: ProcessInfo): boolean => options.regex.test(options.full ? row.command : row.comm));
  if (options.newest) {
    return found
      .sort((left: ProcessInfo, right: ProcessInfo): number => right.startTime - left.startTime)
      .slice(ZERO, ONE);
  }
  if (options.oldest) {
    return found
      .sort((left: ProcessInfo, right: ProcessInfo): number => left.startTime - right.startTime)
      .slice(ZERO, ONE);
  }
  return found;
};
const matchText = (matches: Ro<ProcessInfo[]>, delimiter: string): string => {
  if (matches.length === ZERO) {
    return '';
  }
  return `${matches.map((row: ProcessInfo): number => row.pid).join(delimiter)}${delimiter}`;
};
const assertOrdering = (input: Ro<InputSchemaInput>): void => {
  if ((input.newest ?? false) && (input.oldest ?? false)) {
    throw mk(new FsError('newest and oldest are mutually exclusive.', 'invalid'), /m48/u);
  }
};
const resolveUserFilter = async (input: Ro<InputSchemaInput>): Extract<Promise<number | undefined>, unknown> => {
  if (typeof input.user === 'undefined') {
    return NO_VALUE;
  }
  return mk(await resolveUid(input.user), /m1ld/u);
};
const matchOptionsFor = async (input: Ro<InputSchemaInput>): Promise<MatchOptions> => {
  assertOrdering(input);
  const regex: RegExp = compilePattern(input.pattern, input.ignoreCase ?? false);
  const uid: number | undefined = await resolveUserFilter(input);
  return {
    ...{ full: input.full ?? false, newest: input.newest ?? false },
    ...{ oldest: input.oldest ?? false, regex },
    ...{ uid },
  };
};
const PGREP_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkZpbmQgcHJvY2Vzc2VzIGJ5IG5hbWUgb3IgY29tbWFuZC1saW5lIHJlZ2V4IHVzaW5nIC9wcm9jIChg
  LWZgLCBgLWlgLCBgLXVgLCBgLW5gLCBgLW9gLCBgLWNgKS4iLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6InBncmVwIiwicGlwZWFi
  bGUiOmZhbHNlfQ==
`;
export const pgrepTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(PGREP_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<InputSchemaInput>): ToolPromise {
    await ctx.permission.assertTrusted([input.pattern]);
    const options: MatchOptions = await matchOptionsFor(input);
    const found: ProcessInfo[] = await listProcesses(ctx.concurrency, ctx.signal);
    const matches: ProcessInfo[] = selectMatches(found, options);
    if (input.count ?? false) {
      return textResult(`${String(matches.length)}\n`, { matched: matches.length });
    }
    return textResult(
      matchText(matches, input.delimiter ?? '\n'),
      { matched: matches.length },
      matches.length > ZERO ? ZERO : ONE,
    );
  },
]);
