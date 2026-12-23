import { errorMessage, FsError } from '../core/errors.js';
import { listProcesses, type ProcessInfo } from '../core/procfs.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { NO_VALUE } from '../core/absent.js';
import { resolveUid } from '../core/fsutil.js';
import { typebox } from '../core/typebox.js';
const inputSchema: TObject<{
  count: TOptional<TBoolean>;
  delimiter: TOptional<TString>;
  full: TOptional<TBoolean>;
  ignoreCase: TOptional<TBoolean>;
  newest: TOptional<TBoolean>;
  oldest: TOptional<TBoolean>;
  pattern: TString;
  user: TOptional<TString>;
}> = typebox.object(
  {
    count: typebox.optional(typebox.boolean({ description: 'Print only the match count.' })),
    delimiter: typebox.optional(typebox.string({ description: 'Separator between pids. Default: newline.' })),
    full: typebox.optional(typebox.boolean({ description: 'Match the full command line instead of the name.' })),
    ignoreCase: typebox.optional(typebox.boolean({ description: 'Case-insensitive match.' })),
    newest: typebox.optional(typebox.boolean({ description: 'Return only the newest match.' })),
    oldest: typebox.optional(typebox.boolean({ description: 'Return only the oldest match.' })),
    pattern: typebox.string({ description: 'Process name or command-line regex.', minLength: ONE }),
    user: typebox.optional(typebox.string({ description: 'Only processes owned by this user name or uid.' })),
  },
  { additionalProperties: false },
);
interface MatchOptions {
  full: boolean;
  newest: boolean;
  oldest: boolean;
  regex: RegExp;
  uid: number | undefined;
}

/**
 * Compile the process pattern.
 *
 * @param pattern - Requested pattern. @param ignoreCase - Whether matching is case-insensitive.
 * @returns Compiled matcher.
 */
const compilePattern = (pattern: string, ignoreCase: boolean): RegExp => {
  try {
    return new RegExp(pattern, ignoreCase ? 'i' : '');
  } catch (error: unknown) {
    throw new FsError(`Invalid pattern: ${errorMessage(error)}`, 'invalid');
  }
};

/**
 * Filter the process table and apply the newest/oldest selection.
 *
 * @param rows - Process table. @param options - Filter options. @returns Selected processes.
 */
const selectMatches = (rows: DeepReadonly<ProcessInfo[]>, options: DeepReadonly<MatchOptions>): ProcessInfo[] => {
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

/**
 * Render the matched pids.
 *
 * @param matches - Selected processes. @param delimiter - Separator between pids. @returns Rendered pid list.
 */
const matchText = (matches: DeepReadonly<ProcessInfo[]>, delimiter: string): string => {
  if (matches.length === ZERO) {
    return '';
  }
  return `${matches.map((row: ProcessInfo): number => row.pid).join(delimiter)}${delimiter}`;
};
const assertOrdering = (input: DeepReadonly<Static<typeof inputSchema>>): void => {
  if ((input.newest ?? false) && (input.oldest ?? false)) {
    throw new FsError('newest and oldest are mutually exclusive.', 'invalid');
  }
};

const resolveUserFilter = async (input: DeepReadonly<Static<typeof inputSchema>>): Promise<number | undefined> => {
  if (typeof input.user === 'undefined') {
    return NO_VALUE;
  }
  return await resolveUid(input.user);
};

const matchOptionsFor = async (input: DeepReadonly<Static<typeof inputSchema>>): Promise<MatchOptions> => {
  assertOrdering(input);
  const regex: RegExp = compilePattern(input.pattern, input.ignoreCase ?? false);
  const uid: number | undefined = await resolveUserFilter(input);
  return {
    full: input.full ?? false,
    newest: input.newest ?? false,
    oldest: input.oldest ?? false,
    regex,
    uid,
  };
};

export const pgrepTool = {
  description: 'Find processes by name or command-line regex using /proc (`-f`, `-i`, `-u`, `-n`, `-o`, `-c`).',
  mutates: false,
  name: 'pgrep',
  pipeable: false,
  async run(ctx: DeepReadonly<RunContext>, input: DeepReadonly<Static<typeof inputSchema>>): Promise<ToolResult> {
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
  schema: inputSchema,
} satisfies ToolSpec<Static<typeof inputSchema>>;
