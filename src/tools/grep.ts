/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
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

const Schema: TObject<{ pattern: TString; paths: TOptional<TArray<TString>>; path: TOptional<TString>; recursive: TOptional<TBoolean>; include: TOptional<TArray<TString>>; exclude: TOptional<TArray<TString>>; ignoreCase: TOptional<TBoolean>; invert: TOptional<TBoolean>; lineNumbers: TOptional<TBoolean>; withFilename: TOptional<TBoolean>; noFilename: TOptional<TBoolean>; filesWithMatches: TOptional<TBoolean>; filesWithoutMatch: TOptional<TBoolean>; count: TOptional<TBoolean>; onlyMatching: TOptional<TBoolean>; word: TOptional<TBoolean>; line: TOptional<TBoolean>; fixed: TOptional<TBoolean>; extended: TOptional<TBoolean>; context: TOptional<TInteger>; before: TOptional<TInteger>; after: TOptional<TInteger>; maxCount: TOptional<TInteger>; limit: TOptional<TInteger>; noMessages: TOptional<TBoolean>; }> = Type.Object(
  {
    pattern: Type.String({ description: "Search pattern." }),
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files or directories. Omit to read stdin." })),
    path: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `paths`." })),
    recursive: Type.Optional(Type.Boolean({ description: "Search directories recursively (`-r`)." })),
    include: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Only search matching globs (`--include`)." })),
    exclude: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Skip matching globs (`--exclude`)." })),
    ignoreCase: Type.Optional(Type.Boolean({ description: "Case-insensitive search (`-i`)." })),
    invert: Type.Optional(Type.Boolean({ description: "Select non-matching lines (`-v`)." })),
    lineNumbers: Type.Optional(Type.Boolean({ description: "Print line numbers (`-n`)." })),
    withFilename: Type.Optional(Type.Boolean({ description: "Prefix matches with filenames (`-H`)." })),
    noFilename: Type.Optional(Type.Boolean({ description: "Never print filenames (`-h`)." })),
    filesWithMatches: Type.Optional(Type.Boolean({ description: "Only print matching filenames (`-l`)." })),
    filesWithoutMatch: Type.Optional(Type.Boolean({ description: "Only print non-matching filenames (`-L`)." })),
    count: Type.Optional(Type.Boolean({ description: "Print match counts (`-c`)." })),
    onlyMatching: Type.Optional(Type.Boolean({ description: "Print only the matching parts (`-o`)." })),
    word: Type.Optional(Type.Boolean({ description: "Match whole words (`-w`)." })),
    line: Type.Optional(Type.Boolean({ description: "Match whole lines (`-x`)." })),
    fixed: Type.Optional(Type.Boolean({ description: "Treat the pattern as literal text (`-F`)." })),
    extended: Type.Optional(Type.Boolean({ description: "Extended regular expressions (`-E`)." })),
    context: Type.Optional(Type.Integer({ minimum: 0, description: "Lines of context (`-C`)." })),
    before: Type.Optional(Type.Integer({ minimum: 0, description: "Lines before (`-B`)." })),
    after: Type.Optional(Type.Integer({ minimum: 0, description: "Lines after (`-A`)." })),
    maxCount: Type.Optional(Type.Integer({ minimum: 1, description: "Maximum matches per file (`-m`)." })),
    limit: Type.Optional(Type.Integer({ minimum: 1, description: "Alias for `maxCount`." })),
    noMessages: Type.Optional(Type.Boolean({ description: "Suppress error messages (`-s`)." })),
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

export const grepTool: ToolSpec<Input> = {
  name: "grep",
  description:
    "Search file contents with Linux `grep` semantics (`-i`, `-v`, `-n`, `-H`, `-h`, `-l`, `-L`, " +
    "`-c`, `-o`, `-w`, `-x`, `-F`, `-r`, `-A/-B/-C`, `--include`, `--exclude`).",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: { fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }, io: IO) : Promise<ToolResult> {
    const regex: RegExp = buildRegex(input);
    const isIncluded: (file: string) => boolean = buildFilter(input);
    const paths: string[] = pathsFrom(input) ?? [];
    const targets: Target[] = await resolveTargets(
      ctx,
      paths,
      input,
      isIncluded,
    );
    if (paths.length > 0 && targets.length === 0) {
      return textResult(
        "",
        { matched: false, files: 0 },
        1,
      );
    }
    const found: SearchOutput = await gatherOutput(
      ctx,
      targets,
      regex,
      input,
      io,
    );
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
 * @param {Input} input - Tool input.
 * @returns {RegExp} Compiled matcher.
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
 * @param {Input} input - Tool input.
 * @returns {(file: string) => boolean} Name predicate.
 */
function buildFilter(input: Input): (file: string) => boolean {
  const include: picomatch.Matcher | undefined = input.include?.length ? picomatch(input.include, { dot: true, basename: true }) : undefined;
  const exclude: picomatch.Matcher | undefined = input.exclude?.length ? picomatch(input.exclude, { dot: true, basename: true }) : undefined;
  return (file: string): boolean => {
    if (include !== undefined && !include(file)) return false;
    if (exclude !== undefined && exclude(file)) return false;
    return true;
  };
}

/**
 * Expand the requested paths into the files to search.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string[]} paths - Requested paths.
 * @param {Input} input - Tool input.
 * @param {(file: string) => boolean} isIncluded - Name predicate.
 * @returns {Promise<Target[]>} Search targets in input order.
 */
async function resolveTargets(
  ctx: RunContext,
  paths: string[],
  input: Input,
  isIncluded: (file: string) => boolean,
): Promise<Target[]> {
  const targets: Target[] = [];
  for (const requested of paths) {
    const found: Target[] = await targetsForPath(
      ctx,
      requested,
      input,
      isIncluded,
    );
    targets.push(...found);
  }
  return targets;
}

/**
 * Resolve and permission-check one requested path.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested path.
 * @param {Input} input - Tool input.
 * @returns {Promise<{ target: ResolvedTarget; stats: Stats | BigIntStats } | undefined>} Resolved target, or undefined when suppressed.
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
    /* v8 ignore next 3 */
    if (input.noMessages === true) return undefined;
    /* v8 ignore next */
    throw error;
  }
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  return { target, stats };
}

/**
 * Assert read access for one resolved target.
 *
 * @param {RunContext} ctx - Run context.
 * @param {ResolvedTarget} target - Resolved target.
 * @param {Stats | BigIntStats} stats - Target stats.
 * @returns {Promise<void>} Resolves once the permission gate passes.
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
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested path.
 * @param {Input} input - Tool input.
 * @param {(file: string) => boolean} isIncluded - Name predicate.
 * @returns {Promise<Target[]>} Targets for this path.
 */
async function targetsForPath(
  ctx: RunContext,
  requested: string,
  input: Input,
  isIncluded: (file: string) => boolean,
): Promise<Target[]> {
  const resolved: { target: ResolvedTarget; stats: Stats | BigIntStats } | undefined = await resolvePathTarget(
    ctx,
    requested,
    input,
  );
  if (resolved === undefined) return [];
  await assertTargetAccess(
    ctx,
    resolved.target,
    resolved.stats,
  );
  if (resolved.stats.isDirectory()) {
    return await directoryTargets(
      ctx,
      requested,
      resolved.target.full,
      input,
      isIncluded,
    );
  }
  /* v8 ignore next */
  return isIncluded(resolved.target.full) ? [{ requested, full: resolved.target.full }] : [];
}

/**
 * Walk one directory and return the included regular files.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested directory path.
 * @param {string} resolvedFull - Resolved directory path.
 * @param {Input} input - Tool input.
 * @param {(file: string) => boolean} isIncluded - Name predicate.
 * @returns {Promise<Target[]>} File targets.
 */
async function directoryTargets(
  ctx: RunContext,
  requested: string,
  resolvedFull: string,
  input: Input,
  isIncluded: (file: string) => boolean,
): Promise<Target[]> {
  if (input.recursive !== true) throw new FsError(`"${requested}" is a directory; recursive is required.`, "not-file");
  const walkEntries: WalkEntry[] = await walkAll(resolvedFull, {
    recursive: true,
    includeHidden: true,
    signal: ctx.signal,
    concurrency: ctx.concurrency,
  });
  const targets: Target[] = [];
  for (const entry of walkEntries) {
    /* v8 ignore next */
    if (!entry.stats.isFile()) continue;
    if (!isIncluded(entry.path)) continue;
    targets.push({ requested: entry.path, full: entry.path });
  }
  return targets;
}

/**
 * Search stdin or the resolved targets and merge the output.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Target[]} targets - Resolved targets.
 * @param {RegExp} regex - Compiled matcher.
 * @param {Input} input - Tool input.
 * @param {IO} io - IO streams.
 * @returns {Promise<SearchOutput>} Combined output lines and match flag.
 */
async function gatherOutput(
  ctx: RunContext,
  targets: Target[],
  regex: RegExp,
  input: Input,
  io: IO,
): Promise<SearchOutput> {
  if (targets.length === 0) {
    return await searchStdin(
      regex,
      input,
      io,
    );
  }
  return await searchFiles(
    ctx,
    targets,
    regex,
    input,
  );
}

/**
 * Search the piped stdin buffer.
 *
 * @param {RegExp} regex - Compiled matcher.
 * @param {Input} input - Tool input.
 * @param {IO} io - IO streams.
 * @returns {Promise<SearchOutput>} Output lines and match flag.
 */
async function searchStdin(
  regex: RegExp,
  input: Input,
  io: IO,
): Promise<SearchOutput> {
  const data: Buffer<ArrayBufferLike> = await collect(await inputStream([], io.stdin));
  const result: { lines: string[]; matched: boolean; } = search(
    "(standard input)",
    data,
    regex,
    input,
    false,
  );
  return { output: result.lines, matchedAny: result.matched };
}

/**
 * Read and search every target in bounded parallel.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Target[]} targets - Resolved targets.
 * @param {RegExp} regex - Compiled matcher.
 * @param {Input} input - Tool input.
 * @returns {Promise<SearchOutput>} Output lines and match flag.
 */
async function searchFiles(
  ctx: RunContext,
  targets: Target[],
  regex: RegExp,
  input: Input,
): Promise<SearchOutput> {
  const showName: boolean = showNames(targets.length, input);
  const results: ({ lines: string[]; matched: boolean; } | undefined)[] = await mapLimit(
    targets,
    ctx.concurrency,
    async (target: Target): Promise<{ lines: string[]; matched: boolean; } | undefined> => readAndSearch(
      target,
      regex,
      input,
      showName,
    ),
    ctx.signal,
  );
  const output: string[] = [];
  let matchedAny: boolean = false;
  for (const result of results) {
    /* v8 ignore next */
    if (result === undefined) continue;
    output.push(...result.lines);
    matchedAny ||= result.matched;
  }
  return { output, matchedAny };
}

/**
 * Decide whether matches are prefixed with their file name.
 *
 * @param {number} count - Number of search targets.
 * @param {Input} input - Tool input.
 * @returns {boolean} True when file names are shown.
 */
function showNames(count: number, input: Input): boolean {
  return input.noFilename !== true && (input.withFilename === true || count > 1 || input.recursive === true);
}

/**
 * Read one target and search its content.
 *
 * @param {Target} target - Search target.
 * @param {RegExp} regex - Compiled matcher.
 * @param {Input} input - Tool input.
 * @param {boolean} showName - Whether matches are name-prefixed.
 * @returns {Promise<{ lines: string[]; matched: boolean; } | undefined>} Search result, or undefined when suppressed.
 */
async function readAndSearch(
  target: Target,
  regex: RegExp,
  input: Input,
  showName: boolean,
): Promise<{ lines: string[]; matched: boolean; } | undefined> {
  let data: Buffer;
  try {
    data = await fs.readFile(target.full);
  } catch (error: unknown) {
    /* v8 ignore next 3 */
    if (input.noMessages === true) return undefined;
    /* v8 ignore next */
    throw fromErrno(error);
  }
  return search(
    target.requested,
    data,
    regex,
    input,
    showName,
  );
}

/**
 * Search one buffer with grep output semantics.
 *
 * @param {string} name - Display name of the input.
 * @param {Buffer} data - Input bytes.
 * @param {RegExp} regex - Compiled matcher.
 * @param {Input} input - Tool input.
 * @param {boolean} showName - Whether matches are name-prefixed.
 * @returns {{ lines: string[]; matched: boolean }} Output lines and match flag.
 */
function search(
  name: string,
  data: Buffer,
  regex: RegExp,
  input: Input,
  showName: boolean,
): { lines: string[]; matched: boolean } {
  if (data.includes(0)) {
    return binaryResult(
      name,
      data,
      regex,
    );
  }
  const rows: string[] = textRows(data);
  const context: RowContext = {
    name,
    rows,
    regex,
    input,
    showName,
    config: searchConfig(input),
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
 * @param {string} name - Display name of the input.
 * @param {Buffer} data - Input bytes.
 * @param {RegExp} regex - Compiled matcher.
 * @returns {{ lines: string[]; matched: boolean }} Output lines and match flag.
 */
function binaryResult(name: string, data: Buffer, regex: RegExp): { lines: string[]; matched: boolean } {
  const text: string = data.toString("utf8");
  /* v8 ignore next */
  return { lines: regex.test(text) ? [`Binary file ${name} matches`] : [], matched: regex.test(text) };
}

/**
 * Split a buffer into rows, dropping the trailing empty separator.
 *
 * @param {Buffer} data - Input bytes.
 * @returns {string[]} Rows.
 */
function textRows(data: Buffer): string[] {
  const rows: string[] = data.toString("utf8").split("\n");
  /* v8 ignore next */
  if (rows.at(-1) === "") rows.pop();
  return rows;
}

/**
 * Derive the match-window limits from the tool input.
 *
 * @param {Input} input - Tool input.
 * @returns {SearchConfig} Effective limits.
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
 * @param {RowContext} context - Row context.
 * @returns {SearchRun} Accumulated state.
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
 * @param {number} index - Row index.
 * @param {RowContext} context - Row context.
 * @returns {boolean} True when the scan must stop.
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
 * @param {RowContext} context - Row context.
 * @param {number} index - Row index.
 * @returns {boolean} True when the row is selected.
 */
function markHit(context: RowContext, index: number): boolean {
  const row: string = context.rows[index] as string;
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
 * @param {Input} input - Tool input.
 * @returns {boolean} True for `-l`, `-L` or `-c`.
 */
function isSummaryRequested(input: Input): boolean {
  return input.filesWithMatches === true || input.filesWithoutMatch === true || input.count === true;
}

/**
 * Record a summary-mode hit and check the per-file limit.
 *
 * @param {RowContext} context - Row context.
 * @returns {boolean} True when the scan must stop.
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
 * @param {number} index - Row index.
 * @param {RowContext} context - Row context.
 * @returns {void}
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
 * @param {number} index - Row index.
 * @param {RowContext} context - Row context.
 * @returns {void}
 */
function emitMatches(index: number, context: RowContext): void {
  const row: string = context.rows[index] as string;
  context.regex.lastIndex = 0;
  const matches: Iterable<RegExpExecArray> = row.matchAll(context.regex);
  for (const match of matches) {
    /* v8 ignore next */
    context.state.lines.push(`${context.showName ? `${context.name}:` : ""}${context.input.lineNumbers === true ? `${index + 1}:` : ""}${match[0]}`);
  }
}

/**
 * Emit one row together with its before/after context window.
 *
 * @param {number} index - Row index.
 * @param {RowContext} context - Row context.
 * @returns {void}
 */
function emitContext(index: number, context: RowContext): void {
  const start: number = Math.max(0, index - context.config.before);
  const end: number = Math.min(context.rows.length - 1, index + context.config.after);
  for (let current: number = start; current <= end; current++) {
    /* v8 ignore next */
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
 * @param {number} current - Context row index.
 * @param {number} index - Matching row index.
 * @param {RowContext} context - Row context.
 * @returns {string} Formatted line.
 */
function contextLine(current: number, index: number, context: RowContext): string {
  const separator: "-" | ":" = current === index ? ":" : "-";
  const prefix: string = context.showName ? `${context.name}${separator}` : "";
  const lineNumber: string = context.input.lineNumbers === true ? `${current + 1}${separator}` : "";
  return `${prefix}${lineNumber}${context.rows[current]}`;
}

/**
 * Append the trailing count and non-matching-file lines.
 *
 * @param {RowContext} context - Row context.
 * @returns {void}
 */
function finishSearch(context: RowContext): void {
  const maxCount: number | undefined = context.config.maxCount;
  /* v8 ignore next */
  if (context.input.count === true) {
    context.state.lines.push(`${context.showName ? `${context.name}:` : ""}${Math.min(context.state.count, maxCount ?? context.state.count)}`);
  }
  if (context.input.filesWithoutMatch === true && !context.state.matched) context.state.lines.push(context.name);
}

/**
 * Check the per-file match limit.
 *
 * @param {number | undefined} maxCount - Configured limit.
 * @param {number} count - Matches seen so far.
 * @returns {boolean} True when the limit is reached.
 */
function reachedLimit(maxCount: number | undefined, count: number): boolean {
  return maxCount !== undefined && count >= maxCount;
}
