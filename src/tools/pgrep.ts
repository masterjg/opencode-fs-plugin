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
{"additionalProperties":false,"type":"object","required":["pattern"],\
"properties":{"count":{"description":"Print only the match count.","type":"boolean"},\
"delimiter":{"description":"Separator between pids. Default: newline.","type":"string"},\
"full":{"description":"Match the full command line instead of the name.","type":"boolean"},\
"ignoreCase":{"description":"Case-insensitive match.","type":"boolean"},"newest":{"description":"Return \
only the newest match.","type":"boolean"},"oldest":{"description":"Return only the oldest match.",\
"type":"boolean"},"pattern":{"description":"Process name or command-line regex.","minLength":1,\
"type":"string"},"user":{"description":"Only processes owned by this user name or uid.","type":"string"}}}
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
{"description":"Find processes by name or command-line regex using /proc (\`-f\`, \`-i\`, \`-u\`, \`-n\`, \
\`-o\`, \`-c\`).","mutates":false,"name":"pgrep","pipeable":false}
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
