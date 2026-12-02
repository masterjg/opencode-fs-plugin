import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import type { BigIntStats, Stats } from "node:fs";
import { pathsFrom } from "../core/aliases.js";
import { FsError, fromErrno } from "../core/errors.js";
import { walkAll } from "../core/fsutil.js";
import { mapLimit } from "../core/parallel.js";
import { collect, inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { WalkEntry } from "../core/fsutil.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const FIELDS = {
  bool: (description: string): TOptional<TBoolean> => Type.Optional(Type.Boolean({ description })),
  int: (minimum: number, description: string): TOptional<TInteger> => Type.Optional(Type.Integer({ minimum, description })),
  string: (description: string): TOptional<TString> => Type.Optional(Type.String({ description })),
  list: (description: string): TOptional<TArray<TString>> => Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description })),
};

const Schema = Type.Object(
  {
    pattern: Type.String({ description: "Search pattern." }),
    paths: FIELDS.list("Files or directories. Omit to read stdin."),
    path: FIELDS.string("Alias for a single element of `paths`."),
    recursive: FIELDS.bool("Search directories recursively (`-r`)."),
    include: FIELDS.list("Only search matching globs (`--include`)."),
    exclude: FIELDS.list("Skip matching globs (`--exclude`)."),
    ignoreCase: FIELDS.bool("Case-insensitive search (`-i`)."),
    invert: FIELDS.bool("Select non-matching lines (`-v`)."),
    lineNumbers: FIELDS.bool("Print line numbers (`-n`)."),
    withFilename: FIELDS.bool("Prefix matches with filenames (`-H`)."),
    noFilename: FIELDS.bool("Never print filenames (`-h`)."),
    filesWithMatches: FIELDS.bool("Only print matching filenames (`-l`)."),
    filesWithoutMatch: FIELDS.bool("Only print non-matching filenames (`-L`)."),
    count: FIELDS.bool("Print match counts (`-c`)."),
    onlyMatching: FIELDS.bool("Print only the matching parts (`-o`)."),
    word: FIELDS.bool("Match whole words (`-w`)."),
    line: FIELDS.bool("Match whole lines (`-x`)."),
    fixed: FIELDS.bool("Treat the pattern as literal text (`-F`)."),
    extended: FIELDS.bool("Extended regular expressions (`-E`)."),
    context: FIELDS.int(0, "Lines of context (`-C`)."),
    before: FIELDS.int(0, "Lines before (`-B`)."),
    after: FIELDS.int(0, "Lines after (`-A`)."),
    maxCount: FIELDS.int(1, "Maximum matches per file (`-m`)."),
    limit: FIELDS.int(1, "Alias for `maxCount`."),
    noMessages: FIELDS.bool("Suppress error messages (`-s`)."),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Target {
  requested: string;
  full: string;
}

interface SearchConfig {
  maxCount: number | undefined;
  before: number;
  after: number;
}

interface SearchRun {
  lines: string[];
  matched: boolean;
  count: number;
  lastPrinted: number;
}

interface SearchOutput {
  output: string[];
  matchedAny: boolean;
}

interface RowContext {
  name: string;
  rows: string[];
  regex: RegExp;
  input: Input;
  showName: boolean;
  config: SearchConfig;
  state: SearchRun;
}

interface TargetSearch {
  readonly ctx: RunContext;
  readonly input: Input;
  readonly isIncluded: (file: string) => boolean;
}

interface SearchSource {
  readonly regex: RegExp;
  readonly input: Input;
  readonly showName: boolean;
}

export const grepTool: ToolSpec<Input> = {
  name: "grep",
  description:
    "Search file contents with Linux `grep` semantics (`-i`, `-v`, `-n`, `-H`, `-h`, `-l`, `-L`, " +
    "`-c`, `-o`, `-w`, `-x`, `-F`, `-r`, `-A/-B/-C`, `--include`, `--exclude`).",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: Input, io: IO): Promise<ToolResult> {
    const regex: RegExp = buildRegex(input);
    const isIncluded: (file: string) => boolean = buildFilter(input);
    const paths: string[] = pathsFrom(input) ?? [];
    const targets: Target[] = await resolveTargets(
      { ctx, input, isIncluded },
      paths,
    );
    if (paths.length > 0 && targets.length === 0) {
      return textResult(
        "",
        { matched: false, files: 0 },
        1,
      );
    }
    const found: SearchOutput = targets.length === 0
      ? await searchStdin(regex, input, io)
      : await searchFiles(ctx, targets, regex, input);
    return textResult(
      found.output.map((line: string): string => `${line}\n`).join(""),
      { matched: found.matchedAny, files: targets.length },
      found.matchedAny ? 0 : 1,
    );
  },
};

/**
 * Compile the search pattern with the requested word, line and flag options.
 *
 * @param input - Tool input.
 * @returns Compiled matcher.
 */
function buildRegex(input: Input): RegExp {
  let pattern: string = input.fixed === true ? input.pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : input.pattern;
  if (input.word === true) pattern = `\\b(?:${pattern})\\b`;
  if (input.line === true) pattern = `^(?:${pattern})$`;
  try {
    return new RegExp(pattern, `${input.ignoreCase === true ? "i" : ""}${input.onlyMatching === true ? "g" : ""}`);
  } catch (error: unknown) {
    throw new FsError(`Invalid pattern: ${(error as Error).message}`, "invalid");
  }
}

/**
 * Build the include/exclude name filter.
 *
 * @param input - Tool input.
 * @returns Name predicate.
 */
function buildFilter(input: Input): (file: string) => boolean {
  const include: picomatch.Matcher | undefined = input.include?.length ? picomatch(input.include, { dot: true, basename: true }) : undefined;
  const exclude: picomatch.Matcher | undefined = input.exclude?.length ? picomatch(input.exclude, { dot: true, basename: true }) : undefined;
  return (file: string): boolean => {
    if (include !== undefined && !include(file)) return false;
    if (exclude?.(file) === true) return false;
    return true;
  };
}

/**
 * Expand the requested paths into the files to search.
 *
 * @param search - Resolved context and name predicate.
 * @param paths - Requested paths.
 * @returns Search targets in input order.
 */
async function resolveTargets(search: TargetSearch, paths: string[]): Promise<Target[]> {
  const targets: Target[] = [];
  for (const requested of paths) targets.push(...await targetsForPath(search, requested));
  return targets;
}

/**
 * Resolve and permission-check one requested path.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param input - Tool input.
 * @returns Resolved target, or undefined when suppressed.
 */
async function resolvePathTarget(
  ctx: RunContext,
  requested: string,
  input: Input,
): Promise<{ target: ResolvedTarget; stats: Stats | BigIntStats } | undefined> {
  let target: ResolvedTarget;
  try {
    target = await ctx.sandbox.resolveFollow(requested);
  } catch (error: unknown) {
    if (input.noMessages === true) return undefined;
    throw error;
  }
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  return { target, stats };
}

/**
 * Assert read access for one resolved target.
 *
 * @param ctx - Run context.
 * @param target - Resolved target.
 * @param stats - Target stats.
 * @returns Resolves once the permission gate passes.
 */
async function assertTargetAccess(
  ctx: RunContext,
  target: ResolvedTarget,
  stats: Stats | BigIntStats,
): Promise<void> {
  await ctx.permission.assert([
    {
      target,
      boundary: ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? "directory" : "file"),
    },
  ]);
}

/**
 * Collect the search targets contributed by one requested path.
 *
 * @param search - Resolved context and name predicate.
 * @param requested - Requested path.
 * @returns Targets for this path.
 */
async function targetsForPath(search: TargetSearch, requested: string): Promise<Target[]> {
  const resolved: { target: ResolvedTarget; stats: Stats | BigIntStats } | undefined = await resolvePathTarget(
    search.ctx,
    requested,
    search.input,
  );
  if (resolved === undefined) return [];
  await assertTargetAccess(
    search.ctx,
    resolved.target,
    resolved.stats,
  );
  if (resolved.stats.isDirectory()) return await directoryTargets(search, requested, resolved.target.full);
  return search.isIncluded(resolved.target.full) ? [{ requested, full: resolved.target.full }] : [];
}

/**
 * Walk one directory and return the included regular files.
 *
 * @param search - Resolved context and name predicate.
 * @param requested - Requested directory path.
 * @param resolvedFull - Resolved directory path.
 * @returns File targets.
 */
async function directoryTargets(search: TargetSearch, requested: string, resolvedFull: string): Promise<Target[]> {
  const { ctx, input, isIncluded } = search;
  if (input.recursive !== true) throw new FsError(`"${requested}" is a directory; recursive is required.`, "not-file");
  const walkEntries: WalkEntry[] = await walkAll(resolvedFull, {
    recursive: true,
    includeHidden: true,
    signal: ctx.signal,
    concurrency: ctx.concurrency,
  });
  const targets: Target[] = [];
  for (const entry of walkEntries) {
    if (!entry.stats.isFile()) continue;
    if (!isIncluded(entry.path)) continue;
    targets.push({ requested: entry.path, full: entry.path });
  }
  return targets;
}

/**
 * Search the piped stdin buffer.
 *
 * @param regex - Compiled matcher.
 * @param input - Tool input.
 * @param io - IO streams.
 * @returns Output lines and match flag.
 */
async function searchStdin(
  regex: RegExp,
  input: Input,
  io: IO,
): Promise<SearchOutput> {
  const data: Buffer = await collect(inputStream([], io.stdin));
  const result: { lines: string[]; matched: boolean; } = search(
    "(standard input)",
    data,
    { regex, input, showName: false },
  );
  return { output: result.lines, matchedAny: result.matched };
}

/**
 * Read and search every target in bounded parallel.
 *
 * @param ctx - Run context.
 * @param targets - Resolved targets.
 * @param regex - Compiled matcher.
 * @param input - Tool input.
 * @returns Output lines and match flag.
 */
async function searchFiles(
  ctx: RunContext,
  targets: Target[],
  regex: RegExp,
  input: Input,
): Promise<SearchOutput> {
  const source: SearchSource = { regex, input, showName: showNames(targets.length, input) };
  const results: ({ lines: string[]; matched: boolean; } | undefined)[] = await mapLimit(
    targets,
    ctx.concurrency,
    async (target: Target): Promise<{ lines: string[]; matched: boolean; } | undefined> => readAndSearch(target, source),
    ctx.signal,
  );
  const output: string[] = [];
  let matchedAny: boolean = false;
  for (const result of results) {
    if (result === undefined) continue;
    output.push(...result.lines);
    matchedAny ||= result.matched;
  }
  return { output, matchedAny };
}

/**
 * Decide whether matches are prefixed with their file name.
 *
 * @param count - Number of search targets.
 * @param input - Tool input.
 * @returns True when file names are shown.
 */
function showNames(count: number, input: Input): boolean {
  return input.noFilename !== true && (input.withFilename === true || count > 1 || input.recursive === true);
}

/**
 * Read one target and search its content.
 *
 * @param target - Search target.
 * @param source - Compiled matcher, input and display settings.
 * @returns Search result, or undefined when suppressed.
 */
async function readAndSearch(
  target: Target,
  source: SearchSource,
): Promise<{ lines: string[]; matched: boolean; } | undefined> {
  let data: Buffer;
  try {
    data = await fs.readFile(target.full);
  } catch (error: unknown) {
    if (source.input.noMessages === true) return undefined;
    throw fromErrno(error);
  }
  return search(target.requested, data, source);
}

/**
 * Search one buffer with grep output semantics.
 *
 * @param name - Display name of the input.
 * @param data - Input bytes.
 * @param source - Compiled matcher, input and display settings.
 * @returns Output lines and match flag.
 */
function search(
  name: string,
  data: Buffer,
  source: SearchSource,
): { lines: string[]; matched: boolean } {
  if (data.includes(0)) return binaryResult(name, data, source.regex);
  const rows: string[] = textRows(data);
  const context: RowContext = {
    name,
    rows,
    regex: source.regex,
    input: source.input,
    showName: source.showName,
    config: searchConfig(source.input),
    state: {
      lines: [],
      matched: false,
      count: 0,
      lastPrinted: -1,
    },
  };
  const state: SearchRun = collectRows(context);
  finishSearch(context);
  return { lines: state.lines, matched: state.matched };
}

/**
 * Report a binary file match without scanning its rows.
 *
 * @param name - Display name of the input.
 * @param data - Input bytes.
 * @param regex - Compiled matcher.
 * @returns Output lines and match flag.
 */
function binaryResult(name: string, data: Buffer, regex: RegExp): { lines: string[]; matched: boolean } {
  const text: string = data.toString("utf8");
  return { lines: regex.test(text) ? [`Binary file ${name} matches`] : [], matched: regex.test(text) };
}

/**
 * Split a buffer into rows, dropping the trailing empty separator.
 *
 * @param data - Input bytes.
 * @returns Rows.
 */
function textRows(data: Buffer): string[] {
  const rows: string[] = data.toString("utf8").split("\n");
  if (rows.at(-1) === "") rows.pop();
  return rows;
}

/**
 * Derive the match-window limits from the tool input.
 *
 * @param input - Tool input.
 * @returns Effective limits.
 */
function searchConfig(input: Input): SearchConfig {
  return {
    maxCount: input.maxCount ?? input.limit,
    before: input.before ?? input.context ?? 0,
    after: input.after ?? input.context ?? 0,
  };
}

/**
 * Walk the rows and apply the requested output mode.
 *
 * @param context - Row context.
 * @returns Accumulated state.
 */
function collectRows(context: RowContext): SearchRun {
  for (let index: number = 0; index < context.rows.length; index++) {
    if (runRow(index, context)) break;
  }
  return context.state;
}

/**
 * Test one row and emit or summarize it.
 *
 * @param index - Row index.
 * @param context - Row context.
 * @returns True when the scan must stop.
 */
function runRow(index: number, context: RowContext): boolean {
  if (!markHit(context, index)) return false;
  if (isSummaryRequested(context.input)) return summarizeRow(context);
  emitRow(index, context);
  return reachedLimit(context.config.maxCount, context.state.count);
}

/**
 * Test one row against the matcher and update the match counters.
 *
 * @param context - Row context.
 * @param index - Row index.
 * @returns True when the row is selected.
 */
function markHit(context: RowContext, index: number): boolean {
  const row: string = String(context.rows[index]);
  context.regex.lastIndex = 0;
  const hit: boolean = context.input.invert === true ? !context.regex.test(row) : context.regex.test(row);
  if (!hit) return false;
  context.state.matched = true;
  context.state.count++;
  return true;
}

/**
 * Check whether the input only wants per-file summaries.
 *
 * @param input - Tool input.
 * @returns True for `-l`, `-L` or `-c`.
 */
function isSummaryRequested(input: Input): boolean {
  return input.filesWithMatches === true || input.filesWithoutMatch === true || input.count === true;
}

/**
 * Record a summary-mode hit and check the per-file limit.
 *
 * @param context - Row context.
 * @returns True when the scan must stop.
 */
function summarizeRow(context: RowContext): boolean {
  if (context.input.filesWithMatches === true && !context.state.lines.includes(context.name)) {
    context.state.lines.push(context.name);
  }
  return reachedLimit(context.config.maxCount, context.state.count);
}

/**
 * Emit one selected row in the requested format.
 *
 * @param index - Row index.
 * @param context - Row context.
 * @returns
 */
function emitRow(index: number, context: RowContext): void {
  if (context.input.onlyMatching === true) {
    emitMatches(index, context);
    return;
  }
  emitContext(index, context);
}

/**
 * Emit only the matching parts of one row.
 *
 * @param index - Row index.
 * @param context - Row context.
 * @returns
 */
function emitMatches(index: number, context: RowContext): void {
  const row: string = String(context.rows[index]);
  context.regex.lastIndex = 0;
  const matches: Iterable<RegExpExecArray> = row.matchAll(context.regex);
  for (const match of matches) {
    context.state.lines.push(`${context.showName ? `${context.name}:` : ""}${context.input.lineNumbers === true ? `${String(index + 1)}:` : ""}${match[0]}`);
  }
}

/**
 * Emit one row together with its before/after context window.
 *
 * @param index - Row index.
 * @param context - Row context.
 * @returns
 */
function emitContext(index: number, context: RowContext): void {
  const start: number = Math.max(0, index - context.config.before);
  const end: number = Math.min(context.rows.length - 1, index + context.config.after);
  for (let current: number = start; current <= end; current++) {
    if (current <= context.state.lastPrinted) continue;
    context.state.lines.push(contextLine(
      current,
      index,
      context,
    ));
    context.state.lastPrinted = current;
  }
}

/**
 * Format one context row with the matching separator and prefix.
 *
 * @param current - Context row index.
 * @param index - Matching row index.
 * @param context - Row context.
 * @returns Formatted line.
 */
function contextLine(current: number, index: number, context: RowContext): string {
  const separator: "-" | ":" = current === index ? ":" : "-";
  const prefix: string = context.showName ? `${context.name}${separator}` : "";
  const lineNumber: string = context.input.lineNumbers === true ? `${String(current + 1)}${separator}` : "";
  return `${prefix}${lineNumber}${String(context.rows[current])}`;
}

/**
 * Append the trailing count and non-matching-file lines.
 *
 * @param context - Row context.
 * @returns
 */
function finishSearch(context: RowContext): void {
  const maxCount: number | undefined = context.config.maxCount;
  if (context.input.count === true) {
    context.state.lines.push(`${context.showName ? `${context.name}:` : ""}${String(Math.min(context.state.count, maxCount ?? context.state.count))}`);
  }
  if (context.input.filesWithoutMatch === true && !context.state.matched) context.state.lines.push(context.name);
}

/**
 * Check the per-file match limit.
 *
 * @param maxCount - Configured limit.
 * @param count - Matches seen so far.
 * @returns True when the limit is reached.
 */
function reachedLimit(maxCount: number | undefined, count: number): boolean {
  return maxCount !== undefined && count >= maxCount;
}
