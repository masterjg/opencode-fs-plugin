import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import type { BigIntStats, Stats } from "node:fs";
import { pathsFrom } from "../core/aliases.js";
import { FsError, fromErrno } from "../core/errors.js";
import { walkAll } from "../core/fsutil.js";
import { mapLimit } from "../core/parallel.js";
import { collect, inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import { boolField, closedObject, intField, pathsField, textField } from "../core/text-tool.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { WalkEntry } from "../core/fsutil.js";
import type { ResolvedTarget } from "../core/sandbox.js";

interface Target { requested: string; full: string }
interface SearchConfig { maxCount: number | undefined; before: number; after: number }
interface SearchRun { lines: string[]; matched: boolean; count: number; lastPrinted: number }
interface SearchResult { lines: string[]; matched: boolean }
interface SearchOutput { output: string[]; matchedAny: boolean }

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

const Schema = closedObject({
  pattern: Type.String({ description: "Search pattern." }), paths: pathsField("Files or directories. Omit to read stdin."), path: textField("Alias for a single element of `paths`."), recursive: Type.Optional(Type.Boolean({ description: "Search directories recursively (`-r`)." })),
  include: pathsField("Only search matching globs (`--include`)."), exclude: pathsField("Skip matching globs (`--exclude`)."), ignoreCase: Type.Optional(Type.Boolean({ description: "Case-insensitive search (`-i`)." })), invert: boolField("Select non-matching lines (`-v`)."),
  lineNumbers: Type.Optional(Type.Boolean({ description: "Print line numbers (`-n`)." })), withFilename: boolField("Prefix matches with filenames (`-H`)."), noFilename: Type.Optional(Type.Boolean({ description: "Never print filenames (`-h`)." })), filesWithMatches: boolField("Only print matching filenames (`-l`)."),
  filesWithoutMatch: Type.Optional(Type.Boolean({ description: "Only print non-matching filenames (`-L`)." })), count: boolField("Print match counts (`-c`)."), onlyMatching: Type.Optional(Type.Boolean({ description: "Print only the matching parts (`-o`)." })), word: boolField("Match whole words (`-w`)."),
  line: Type.Optional(Type.Boolean({ description: "Match whole lines (`-x`)." })), fixed: boolField("Treat the pattern as literal text (`-F`)."), extended: Type.Optional(Type.Boolean({ description: "Extended regular expressions (`-E`)." })), context: Type.Optional(Type.Integer({ minimum: 0, description: "Lines of context (`-C`)." })),
  before: intField("Lines before (`-B`).", 0), after: Type.Optional(Type.Integer({ minimum: 0, description: "Lines after (`-A`)." })), maxCount: intField("Maximum matches per file (`-m`).", 1), limit: Type.Optional(Type.Integer({ minimum: 1, description: "Alias for `maxCount`." })), noMessages: boolField("Suppress error messages (`-s`)."),
});

type Input = Static<typeof Schema>;

/**
 * Compile the search pattern with the requested word, line and flag options.
 *
 * @param input - Tool input.
 * @returns Compiled matcher.
 */
const buildRegex = (input: Input): RegExp => {
  let pattern: string = input.fixed === true ? input.pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : input.pattern;
  if (input.word === true) pattern = `\\b(?:${pattern})\\b`;
  if (input.line === true) pattern = `^(?:${pattern})$`;
  const flags: string = `${input.ignoreCase === true ? "i" : ""}${input.onlyMatching === true ? "g" : ""}`;
  try { return new RegExp(pattern, flags); } catch (error: unknown) { throw new FsError(`Invalid pattern: ${(error as Error).message}`, "invalid"); }
};

/**
 * Build the include/exclude name filter.
 *
 * @param input - Tool input.
 * @returns Name predicate.
 */
const buildFilter = (input: Input): (file: string) => boolean => {
  const include: picomatch.Matcher | undefined = input.include?.length ? picomatch(input.include, { dot: true, basename: true }) : undefined;
  const exclude: picomatch.Matcher | undefined = input.exclude?.length ? picomatch(input.exclude, { dot: true, basename: true }) : undefined;
  return (file: string): boolean => (include === undefined || include(file)) && exclude?.(file) !== true;
};

/**
 * Expand the requested paths into the files to search.
 *
 * @param search - Resolved context and name predicate.
 * @param paths - Requested paths.
 * @returns Search targets in input order.
 */
const resolveTargets = async (search: TargetSearch, paths: string[]): Promise<Target[]> => {
  const targets: Target[] = [];
  for (const requested of paths) targets.push(...await targetsForPath(search, requested));
  return targets;
};

/**
 * Resolve and permission-check one requested path.
 *
 * @param search - Resolved context and name predicate.
 * @param requested - Requested path.
 * @returns Resolved target, or undefined when suppressed.
 */
const resolvePathTarget = async (search: TargetSearch, requested: string): Promise<{ target: ResolvedTarget; stats: Stats | BigIntStats } | undefined> => {
  let target: ResolvedTarget;
  try { target = await search.ctx.sandbox.resolveFollow(requested); } catch (error: unknown) { if (search.input.noMessages === true) return undefined; throw error; }
  return { target, stats: await search.ctx.sandbox.lstat(target.full, requested) };
};

/**
 * Assert read access for one resolved target.
 *
 * @param ctx - Run context.
 * @param target - Resolved target.
 * @param stats - Target stats.
 * @returns Resolves once the permission gate passes.
 */
const assertTargetAccess = async (ctx: RunContext, target: ResolvedTarget, stats: Stats | BigIntStats): Promise<void> => {
  await ctx.permission.assert([{ target, boundary: ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? "directory" : "file") }]);
};

/**
 * Collect the search targets contributed by one requested path.
 *
 * @param search - Resolved context and name predicate.
 * @param requested - Requested path.
 * @returns Targets for this path.
 */
const targetsForPath = async (search: TargetSearch, requested: string): Promise<Target[]> => {
  const resolved: { target: ResolvedTarget; stats: Stats | BigIntStats } | undefined = await resolvePathTarget(search, requested);
  if (resolved === undefined) return [];
  await assertTargetAccess(search.ctx, resolved.target, resolved.stats);
  if (resolved.stats.isDirectory()) return await directoryTargets(search, requested, resolved.target.full);
  return search.isIncluded(resolved.target.full) ? [{ requested, full: resolved.target.full }] : [];
};

/**
 * Walk one directory and return the included regular files.
 *
 * @param search - Resolved context and name predicate.
 * @param requested - Requested directory path.
 * @param resolvedFull - Resolved directory path.
 * @returns File targets.
 */
const directoryTargets = async (search: TargetSearch, requested: string, resolvedFull: string): Promise<Target[]> => {
  const { ctx, input, isIncluded } = search;
  if (input.recursive !== true) throw new FsError(`"${requested}" is a directory; recursive is required.`, "not-file");
  const walkOptions = { includeHidden: true, signal: ctx.signal, concurrency: ctx.concurrency };
  const walkEntries: WalkEntry[] = await walkAll(resolvedFull, walkOptions);
  return walkEntries.filter((entry: WalkEntry): boolean => entry.stats.isFile() && isIncluded(entry.path)).map((entry: WalkEntry): Target => ({ requested: entry.path, full: entry.path }));
};

/**
 * Search the piped stdin buffer.
 *
 * @param regex - Compiled matcher.
 * @param input - Tool input.
 * @param io - IO streams.
 * @returns Output lines and match flag.
 */
const searchStdin = async (options: { regex: RegExp; input: Input; io: IO }): Promise<SearchOutput> => {
  const data: Buffer = await collect(inputStream([], options.io.stdin));
  const result: SearchResult = search("(standard input)", data, { regex: options.regex, input: options.input, showName: false });
  return { output: result.lines, matchedAny: result.matched };
};

/**
 * Read one target and search its content.
 *
 * @param target - Search target.
 * @param source - Compiled matcher, input and display settings.
 * @returns Search result, or undefined when suppressed.
 */
const readAndSearch = async (target: Target, source: SearchSource): Promise<SearchResult | undefined> => {
  let data: Buffer;
  try { data = await fs.readFile(target.full); } catch (error: unknown) { if (source.input.noMessages === true) return undefined; throw fromErrno(error); }
  return search(target.requested, data, source);
};

/**
 * Read and search every target in bounded parallel.
 *
 * @param ctx - Run context.
 * @param targets - Resolved targets.
 * @param regex - Compiled matcher.
 * @param input - Tool input.
 * @returns Output lines and match flag.
 */
const searchFiles = async (ctx: RunContext, targets: Target[], regex: RegExp, input: Input): Promise<SearchOutput> => {
  const source: SearchSource = { regex, input, showName: input.noFilename !== true && (input.withFilename === true || targets.length > 1 || input.recursive === true) };
  const results: (SearchResult | undefined)[] = await mapLimit(targets, ctx.concurrency, async (target: Target): Promise<SearchResult | undefined> => readAndSearch(target, source), ctx.signal);
  const output: string[] = [];
  let matchedAny: boolean = false;
  for (const result of results) { if (result === undefined) continue; output.push(...result.lines); matchedAny ||= result.matched; }
  return { output, matchedAny };
};

/**
 * Search one buffer with grep output semantics.
 *
 * @param name - Display name of the input.
 * @param data - Input bytes.
 * @param source - Compiled matcher, input and display settings.
 * @returns Output lines and match flag.
 */
const search = (name: string, data: Buffer, source: SearchSource): SearchResult => {
  if (data.includes(0)) return binaryResult(name, data, source.regex);
  const context: RowContext = { name, rows: textRows(data), regex: source.regex, input: source.input, showName: source.showName, config: searchConfig(source.input), state: { lines: [], matched: false, count: 0, lastPrinted: -1 } };
  const state: SearchRun = collectRows(context);
  finishSearch(context);
  const { lines, matched } = state;
  return { lines, matched };
};

/**
 * Report a binary file match without scanning its rows.
 *
 * @param name - Display name of the input.
 * @param data - Input bytes.
 * @param regex - Compiled matcher.
 * @returns Output lines and match flag.
 */
const binaryResult = (name: string, data: Buffer, regex: RegExp): SearchResult => {
  const matched: boolean = regex.test(data.toString("utf8"));
  return { lines: matched ? [`Binary file ${name} matches`] : [], matched };
};

/**
 * Split a buffer into rows, dropping the trailing empty separator.
 *
 * @param data - Input bytes.
 * @returns Rows.
 */
const textRows = (data: Buffer): string[] => {
  const rows: string[] = data.toString("utf8").split("\n");
  if (rows.at(-1) === "") rows.pop();
  return rows;
};

/**
 * Derive the match-window limits from the tool input.
 *
 * @param input - Tool input.
 * @returns Effective limits.
 */
const searchConfig = (input: Input): SearchConfig => ({ maxCount: input.maxCount ?? input.limit, before: input.before ?? input.context ?? 0, after: input.after ?? input.context ?? 0 });

/**
 * Walk the rows and apply the requested output mode.
 *
 * @param context - Row context.
 * @returns Accumulated state.
 */
const collectRows = (context: RowContext): SearchRun => {
  for (let index: number = 0; index < context.rows.length; index++) if (runRow(index, context)) break;
  return context.state;
};

/**
 * Test one row and emit or summarize it.
 *
 * @param index - Row index.
 * @param context - Row context.
 * @returns True when the scan must stop.
 */
const runRow = (index: number, context: RowContext): boolean => {
  if (!markHit(context, index)) return false;
  if (isSummaryRequested(context.input)) return summarizeRow(context);
  if (context.input.onlyMatching === true) emitMatches(String(context.rows[index]), context, index);
  else emitContext(index, context);
  return reachedLimit(context.config.maxCount, context.state.count);
};

/**
 * Test one row against the matcher and update the match counters.
 *
 * @param context - Row context.
 * @param index - Row index.
 * @returns True when the row is selected.
 */
const markHit = (context: RowContext, index: number): boolean => {
  const row: string = String(context.rows[index]);
  context.regex.lastIndex = 0;
  if (!(context.input.invert === true ? !context.regex.test(row) : context.regex.test(row))) return false;
  context.state.matched = true;
  context.state.count++;
  return true;
};

/**
 * Check whether the input only wants per-file summaries.
 *
 * @param input - Tool input.
 * @returns True for `-l`, `-L` or `-c`.
 */
const isSummaryRequested = (input: Input): boolean => input.filesWithMatches === true || input.filesWithoutMatch === true || input.count === true;

/**
 * Record a summary-mode hit and check the per-file limit.
 *
 * @param context - Row context.
 * @returns True when the scan must stop.
 */
const summarizeRow = (context: RowContext): boolean => {
  if (context.input.filesWithMatches === true && !context.state.lines.includes(context.name)) context.state.lines.push(context.name);
  const limited: boolean = reachedLimit(context.config.maxCount, context.state.count);
  return limited;
};

/**
 * Emit only the matching parts of one precomputed row.
 *
 * @param row - Row text.
 * @param context - Row context.
 * @param index - Row index.
 * @returns
 */
const emitMatches = (row: string, context: RowContext, index: number): void => {
  context.regex.lastIndex = 0;
  for (const match of row.matchAll(context.regex)) context.state.lines.push(`${context.showName ? `${context.name}:` : ""}${context.input.lineNumbers === true ? `${String(index + 1)}:` : ""}${match[0]}`);
};

/**
 * Emit one row together with its before/after context window.
 *
 * @param index - Row index.
 * @param context - Row context.
 * @returns
 */
const emitContext = (index: number, context: RowContext): void => {
  const start: number = Math.max(0, index - context.config.before);
  const end: number = Math.min(context.rows.length - 1, index + context.config.after);
  for (let current: number = start; current <= end; current++) {
    if (current <= context.state.lastPrinted) continue;
    context.state.lines.push(contextLine(current, index, context));
    context.state.lastPrinted = current;
  }
};

/**
 * Format one context row with the matching separator and prefix.
 *
 * @param current - Context row index.
 * @param index - Matching row index.
 * @param context - Row context.
 * @returns Formatted line.
 */
const contextLine = (current: number, index: number, context: RowContext): string => {
  const separator: "-" | ":" = current === index ? ":" : "-";
  const prefix: string = context.showName ? `${context.name}${separator}` : "";
  const lineNumber: string = context.input.lineNumbers === true ? `${String(current + 1)}${separator}` : "";
  return `${prefix}${lineNumber}${String(context.rows[current])}`;
};

/**
 * Append the trailing count and non-matching-file lines.
 *
 * @param context - Row context.
 * @returns
 */
const finishSearch = (context: RowContext): void => {
  const maxCount: number | undefined = context.config.maxCount;
  if (context.input.count === true) context.state.lines.push(`${context.showName ? `${context.name}:` : ""}${String(Math.min(context.state.count, maxCount ?? context.state.count))}`);
  if (context.input.filesWithoutMatch === true && !context.state.matched) context.state.lines.push(context.name);
};

/**
 * Check the per-file match limit.
 *
 * @param maxCount - Configured limit.
 * @param count - Matches seen so far.
 * @returns True when the limit is reached.
 */
const reachedLimit = (maxCount: number | undefined, count: number): boolean => maxCount !== undefined && count >= maxCount;

/**
 * Search files or stdin and render the grep output.
 *
 * @param ctx - Run context.
 * @param input - Parsed grep input.
 * @param io - IO streams.
 * @returns The grep result.
 */
const runGrep = async (ctx: RunContext, input: Input, io: IO): Promise<ToolResult> => {
  const regex: RegExp = buildRegex(input);
  const isIncluded: (file: string) => boolean = buildFilter(input);
  const paths: string[] = pathsFrom(input) ?? [];
  const targets: Target[] = await resolveTargets({ ctx, input, isIncluded }, paths);
  if (paths.length > 0 && targets.length === 0) return textResult("", { matched: false, files: 0 }, 1);
  const found: SearchOutput = targets.length === 0 ? await searchStdin({ regex, input, io }) : await searchFiles(ctx, targets, regex, input);
  return textResult(found.output.map((line: string): string => `${line}\n`).join(""), { matched: found.matchedAny, files: targets.length }, found.matchedAny ? 0 : 1);
};

export const grepTool: ToolSpec<Input> = { schema: Schema, name: "grep", description: "Search file contents with Linux `grep` semantics (`-i`, `-v`, `-n`, `-H`, `-h`, `-l`, `-L`, `-c`, `-o`, `-w`, `-x`, `-F`, `-r`, `-A/-B/-C`, `--include`, `--exclude`).", mutates: false, pipeable: "filter", run: runGrep };
