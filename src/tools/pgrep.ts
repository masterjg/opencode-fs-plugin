import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { errorMessage, FsError } from '../core/errors.js';
import { listProcesses, type ProcessInfo } from '../core/procfs.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { NO_VALUE } from '../core/absent.js';
import { readOnlyTool } from '../core/tool-spec.js';
import { resolveUid } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    count: schemaOptional(schemaBoolean({ description: 'Print only the match count.' })),
    delimiter: schemaOptional(schemaString({ description: 'Separator between pids. Default: newline.' })),
    full: schemaOptional(schemaBoolean({ description: 'Match the full command line instead of the name.' })),
    ignoreCase: schemaOptional(schemaBoolean({ description: 'Case-insensitive match.' })),
    newest: schemaOptional(schemaBoolean({ description: 'Return only the newest match.' })),
    oldest: schemaOptional(schemaBoolean({ description: 'Return only the oldest match.' })),
    pattern: schemaString({ description: 'Process name or command-line regex.', minLength: ONE }),
    user: schemaOptional(schemaString({ description: 'Only processes owned by this user name or uid.' })),
  },
  { additionalProperties: false },
);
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
    throw new FsError('newest and oldest are mutually exclusive.', 'invalid');
  }
};
const resolveUserFilter = async (input: Ro<InputSchemaInput>): Promise<number | undefined> => {
  if (typeof input.user === 'undefined') {
    return NO_VALUE;
  }
  return await resolveUid(input.user);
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
const runPgrep = async function runPgrep(ctx: Ctx, input: Ro<InputSchemaInput>): ToolPromise {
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
};
export const pgrepTool: ToolSpec<InputSchemaInput> = readOnlyTool<InputSchemaInput>(
  'pgrep',
  'Find processes by name or command-line regex using /proc (`-f`, `-i`, `-u`, `-n`, `-o`, `-c`).',
  [inputSchema, runPgrep],
);
