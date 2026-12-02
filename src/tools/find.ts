import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import { pathsFrom } from "../core/aliases.js";
import { FsError } from "../core/errors.js";
import { num, walkAll } from "../core/fsutil.js";
import { textResult, type ToolSpec } from "../core/types.js";
import { boolField, closedObject, intField, pathsField, textField } from "../core/text-tool.js";
import { matches, renderMatch, timeValue } from "./find-match.js";
import type { NewerXY, Patterns, ScanSettings } from "./find-match.js";
import { rmTool } from "./rm.js";
import { trashTool } from "./trash.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";

type MatchAction = "print" | "delete" | "trash";
type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

interface Match {
  requested: string;
  full: string;
  stats: FileStats;
  root: string;
  depth: number;
  isRoot: boolean;
}

interface Scan extends ScanSettings<Input> {
  readonly ctx: RunContext;
}

/** A reference-file lookup on a context that can resolve and gate paths. */
type ReferenceRequest = Readonly<{ ctx: Pick<RunContext, "permission" | "sandbox">; reference: string }>;

const ACTION_VALUES = Type.Union([Type.Literal("print"), Type.Literal("delete"), Type.Literal("trash")], { description: "What to do with matches. Default `print`. `delete`/`trash` are destructive and assert `fs_rm`/`fs_trash`; the starting directory itself is never removed." });

const Schema = closedObject({
  action: Type.Optional(ACTION_VALUES), recursive: boolField("Delete matched directories recursively (`action: delete` only)."),
  path: textField("Alias for a single element of `paths`."), paths: pathsField("Starting paths. Default: ['.']."),
  name: Type.Optional(Type.String({ description: "Filename glob (`-name`)." })), iname: textField("Case-insensitive filename glob (`-iname`)."), pathPattern: Type.Optional(Type.String({ description: "Path glob (`-path`)." })),
  lname: textField("Symlink target glob (`-lname`)."), ilname: Type.Optional(Type.String({ description: "Case-insensitive symlink target glob (`-ilname`)." })), regex: textField("Full-path regular expression (`-regex`)."),
  iregex: Type.Optional(Type.String({ description: "Case-insensitive full-path regex (`-iregex`)." })),
  type: Type.Optional(Type.Union([Type.Literal("f"), Type.Literal("d"), Type.Literal("l"), Type.Literal("p"), Type.Literal("s")], { description: "Entry type (`-type`)." })),
  size: Type.Optional(Type.String({ description: "Size expression, e.g. +10k or -1M (`-size`)." })), mtime: textField("Modification age in days, e.g. +7 (`-mtime`)."), mmin: Type.Optional(Type.String({ description: "Modification age in minutes (`-mmin`)." })),
  maxDepth: intField("Maximum depth (`-maxdepth`).", 0), minDepth: Type.Optional(Type.Integer({ minimum: 0, description: "Minimum depth (`-mindepth`)." })), empty: boolField("Empty files or directories (`-empty`)."),
  perm: Type.Optional(Type.String({ description: "Octal permission mode (`-perm`)." })), uid: intField("Numeric owner uid (`-uid`).", 0), gid: Type.Optional(Type.Integer({ minimum: 0, description: "Numeric group gid (`-gid`)." })),
  user: textField("Owner name or uid (`-user`)."), group: Type.Optional(Type.String({ description: "Group name or gid (`-group`)." })), links: textField("Hard-link count expression, e.g. +1 (`-links`)."),
  inum: intField("Exact inode number (`-inum`).", 0), samefile: Type.Optional(Type.String({ description: "Same device and inode as this path (`-samefile`)." })), fstype: textField("Filesystem type, e.g. ext4, tmpfs, nfs (`-fstype`)."),
  newer: Type.Optional(Type.String({ description: "Only entries newer than this file (`-newer`)." })), newerXY: textField("GNU -newerXY expression as XY:path, e.g. mm:/tmp/ref."), printf: Type.Optional(Type.String({ description: "Per-match format string (`-printf`)." })),
  follow: boolField("Follow symlinks (`-L`)."), print0: Type.Optional(Type.Boolean({ description: "NUL-separated output (`-print0`)." })), sort: boolField("Sort results lexically. Default: true."),
});

type Input = Static<typeof Schema>;

let userMap: Map<string, number> | undefined;
let groupMap: Map<string, number> | undefined;

/**
 * Reject action combinations that the tool does not support.
 *
 * @param input - Parsed find input.
 * @param action - Requested action.
 * @returns
 */
const assertActionCombination = (input: Input, action: MatchAction): void => {
  if (action !== "print" && (input.printf !== undefined || input.print0 === true)) throw new FsError("find action delete/trash cannot be combined with printf or print0.", "invalid");
  if (input.recursive === true && action !== "delete") throw new FsError("find recursive requires action: delete.", "invalid");
};

/**
 * Compile an optional glob predicate.
 *
 * @param pattern - Glob, or undefined when unused.
 * @param options - Picomatch options.
 * @returns Matcher, or undefined.
 */
const globFor = (pattern: string | undefined, options: picomatch.PicomatchOptions): ((value: string) => boolean) | undefined => (pattern === undefined ? undefined : picomatch(pattern, options));

/**
 * Compile every name, path and regex predicate once.
 *
 * @param input - Parsed find input.
 * @returns The predicate bundle.
 */
const buildPatterns = (input: Input): Patterns => ({
  nameMatch: globFor(input.name, { dot: true }),
  inameMatch: globFor(input.iname, { dot: true, nocase: true }),
  // GNU find lets `*` cross path separators in `-path`.
  pathMatch: globFor(input.pathPattern, { dot: true, bash: true }),
  lnameMatch: globFor(input.lname, { dot: true }),
  ilnameMatch: globFor(input.ilname, { dot: true, nocase: true }),
  regex: input.regex === undefined ? undefined : new RegExp(input.regex),
  iregex: input.iregex === undefined ? undefined : new RegExp(input.iregex, "i"),
  fstype: input.fstype,
  fstypeCache: new Map(),
});

/**
 * Resolve reference-file and owner/group predicates on the scan.
 *
 * @param scan - Run context, tool input and resolved predicates.
 * @returns Resolves once reference predicates are filled in.
 */
const resolveReferences = async (scan: Scan): Promise<void> => {
  const { ctx, input, patterns } = scan;
  if (input.newer !== undefined) patterns.newer = num((await referenceStats({ ctx, reference: input.newer })).mtimeMs);
  if (input.newerXY !== undefined) patterns.newerXY = await parseNewerXY(ctx, input.newerXY);
  if (input.samefile !== undefined) {
    const { dev, ino }: FileStats = await referenceStats({ ctx, reference: input.samefile });
    patterns.samefile = { dev: num(dev), ino: num(ino) };
  }
  patterns.gid = input.gid ?? await resolveId(input.group, "group");
  patterns.uid = input.uid ?? await resolveId(input.user, "user");
};

/**
 * Walk one starting path and collect its matches.
 *
 * @param scan - Run context, tool input and resolved predicates.
 * @param requested - Requested root path.
 * @returns Matches below the root.
 */
async function scanRoot(scan: Scan, requested: string): Promise<Match[]> {
  const { ctx, input } = scan;
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  await ctx.permission.assert([{ target, boundary: target.full }]);
  const rootStats: FileStats = input.follow === true ? await ctx.sandbox.stat(target.full, requested) : await ctx.sandbox.lstat(target.full, requested);
  if (!rootStats.isDirectory() || input.maxDepth === 0) {
    const rootMatch: Match = { requested, full: target.full, stats: rootStats, root: target.full, depth: 0, isRoot: true };
    return await matches(target.full, rootStats, scan) ? [rootMatch] : [];
  }
  const walkEntries: WalkEntry[] = await walkAll(target.full, { recursive: true, followSymlinks: input.follow === true, ...(input.maxDepth === undefined ? {} : { maxDepth: input.maxDepth }), includeHidden: true, signal: ctx.signal, concurrency: ctx.concurrency });
  return await walkedMatches(walkEntries, target.full, scan);
}

/**
 * Filter walked entries by depth and predicates.
 *
 * @param walkEntries - Walked entries.
 * @param root - Scan root.
 * @param scan - Run context, tool input and resolved predicates.
 * @returns Matching entries.
 */
const walkedMatches = async (walkEntries: WalkEntry[], root: string, scan: Scan): Promise<Match[]> => {
  const found: Match[] = [];
  for (const entry of walkEntries) {
    const depth: number = path.relative(root, entry.path).split(path.sep).length;
    if (scan.input.minDepth !== undefined && depth < scan.input.minDepth) continue;
    if (await matches(entry.path, entry.stats, scan)) found.push({ requested: entry.path, full: entry.path, stats: entry.stats, root, depth, isRoot: false });
  }
  return found;
};

/**
 * Deduplicate matches and order them deepest-first for removal.
 *
 * @param found - Matched entries.
 * @returns Unique removal targets.
 */
const removalTargets = (found: Match[]): Match[] => {
  const targets: Match[] = found.filter((match: Match): boolean => !(match.isRoot && match.stats.isDirectory())).sort((a: Match, b: Match): number => b.depth - a.depth || a.full.localeCompare(b.full));
  return [...new Map(targets.map((match: Match): [string, Match] => [match.full, match])).values()];
};

/**
 * Delete or trash the matched entries through the sibling tools.
 *
 * @param request - Scan, matched entries and the delete or trash action.
 * @returns Action result.
 */
const applyAction = async ({ scan, found, action }: Readonly<{ scan: Scan; found: Match[]; action: MatchAction }>): Promise<ToolResult> => {
  const { ctx, input } = scan;
  const unique: Match[] = removalTargets(found);
  if (unique.length === 0) return textResult("", { found: found.length, action, ...(action === "delete" ? { removed: [] } : { trashed: [] }) });
  const pathsToChange: string[] = unique.map((match: Match): string => match.full);
  const gated: RunContext = { ...ctx, permission: ctx.permissionFor(action === "delete" ? "fs_rm" : "fs_trash") };
  const result: ToolResult = action === "delete" ? await rmTool.run(gated, { paths: pathsToChange, recursive: input.recursive === true, force: true }, {}) : await trashTool.run(gated, { paths: pathsToChange }, {});
  return textResult("", { found: found.length, action, ...result.metadata });
};

/**
 * Render every match through the printf formatter.
 *
 * @param found - Matched entries.
 * @param scan - Run context, tool input and resolved predicates.
 * @returns Rendered and optionally sorted output lines.
 */
const renderResults = async (found: Match[], scan: Scan): Promise<string[]> => {
  const results: string[] = [];
  for (const match of found) results.push(await renderMatch({ display: match.requested, full: match.full, stats: match.stats, root: match.root, depth: match.depth, input: scan.input, patterns: scan.patterns }));
  if (scan.input.sort !== false) results.sort((a: string, b: string): number => a.localeCompare(b));
  return results;
};

/**
 * Join rendered matches with the requested terminator.
 *
 * @param results - Rendered matches.
 * @param input - Parsed find input.
 * @returns The find result.
 */
const printResults = (results: string[], input: Input): ToolResult => {
  if (input.printf !== undefined) return textResult(results.join(""), { found: results.length });
  const separator: "\n" | "\0" = input.print0 === true ? "\0" : "\n";
  return textResult(results.length === 0 ? "" : results.join(separator) + separator, { found: results.length });
};

/**
 * Resolve and permission-check a reference path before reading its stats.
 *
 * @param ctx - Run context.
 * @param reference - Reference path.
 * @returns The reference stats.
 */
const referenceStats = async ({ ctx, reference }: ReferenceRequest): Promise<FileStats> => {
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(reference, { allowRoot: true });
  await ctx.permission.assert([{ target, boundary: target.full }]);
  return ctx.sandbox.lstat(target.full, reference);
};

/**
 * Parse a GNU `-newerXY` expression and resolve its reference time.
 *
 * @param ctx - Context that can resolve and gate the reference path.
 * @param expression - Raw `XY:path` expression.
 * @returns The parsed predicate.
 */
async function parseNewerXY(ctx: Pick<RunContext, "permission" | "sandbox">, expression: string): Promise<NewerXY> {
  const match: RegExpExecArray | null = /^([acmB])([acmB]):(.+)$/.exec(expression);
  if (match === null) throw new FsError("newerXY must look like mm:/path.", "invalid");
  const reference: FileStats = await referenceStats({ ctx, reference: String(match[3]) });
  return { x: match[1] as NewerXY["x"], y: match[2] as NewerXY["y"], value: timeValue(reference, match[2] as NewerXY["y"]) };
}

/**
 * Resolve a numeric or named user/group id.
 *
 * @param value - Raw name or id.
 * @param kind - Which id namespace to use.
 * @returns The id, null for an unknown name, or undefined when unused.
 */
const resolveId = async (value: string | undefined, kind: "user" | "group"): Promise<number | null | undefined> => {
  if (value === undefined) return undefined;
  if (/^\d+$/.test(value)) return Number(value);
  return (await loadNameCache(kind)).get(value) ?? null;
};

/**
 * Loads a passwd/group style name-to-id map.
 *
 * @param file - Source file.
 * @returns The parsed map.
 */
const loadNameMap = async (file: string): Promise<Map<string, number>> => {
  const map = new Map<string, number>();
  const text: string = await fs.readFile(file, "utf8").catch((): string => "");
  for (const line of text.split("\n")) {
    const fields: string[] = line.split(":");
    if (fields.length > 2) map.set(String(fields[0]), Number(fields[2]));
  }
  return map;
};

/**
 * Loads and caches the passwd or group map.
 *
 * @param kind - Which name map to load.
 * @returns The cached map.
 */
const loadNameCache = async (kind: "user" | "group"): Promise<Map<string, number>> => {
  if (kind === "user") return userMap ??= await loadNameMap("/etc/passwd");
  return groupMap ??= await loadNameMap("/etc/group");
};

/**
 * Find entries with the requested predicates and optional action.
 *
 * @param ctx - Run context.
 * @param input - Parsed find input.
 * @param _io - Unused pipe input; present for the shared tool signature.
 * @returns The find result.
 */
async function runFind(ctx: RunContext, input: Input, _io: IO = {}): Promise<ToolResult> {
  const action: MatchAction = input.action ?? "print";
  assertActionCombination(input, action);
  const paths: string[] = pathsFrom(input) ?? ["."];
  const scan: Scan = { ctx, input, patterns: buildPatterns(input) };
  await resolveReferences(scan);
  const found: Match[] = [];
  for (const requested of paths) found.push(...await scanRoot(scan, requested));
  if (action !== "print") return await applyAction({ scan, found, action });
  return printResults(await renderResults(found, scan), input);
}

export const findTool: ToolSpec<Input> = { schema: Schema, mutates: true, name: "find", description: "Find entries with Linux-like predicates: `-name`, `-iname`, `-path`, `-lname`, `-ilname`, `-regex`, `-iregex`, `-type`, `-size`, `-mtime`, `-mmin`, `-maxdepth`, `-mindepth`, `-empty`, `-perm`, `-uid`, `-gid`, `-user`, `-group`, `-links`, `-inum`, `-samefile`, `-fstype`, `-newer`, `-newerXY`, `-printf`, `-L`, `-print0`. `action` can print, delete, or trash matches; the starting directory itself is never removed.", pipeable: false, run: runFind };
