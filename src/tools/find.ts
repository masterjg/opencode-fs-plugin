import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { pathsFrom } from "../core/aliases.js";
import { FsError } from "../core/errors.js";
import { num, walkAll } from "../core/fsutil.js";
import { textResult, type ToolSpec } from "../core/types.js";
import { matches, renderMatch, timeValue } from "./find-match.js";
import type { NewerXY, Patterns, ScanSettings } from "./find-match.js";
import { rmTool } from "./rm.js";
import { trashTool } from "./trash.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";

const FIELDS = {
  list: (description: string): TOptional<TArray<TString>> => Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description })),
  bool: (description: string): TOptional<TBoolean> => Type.Optional(Type.Boolean({ description })),
  string: (description: string): TOptional<TString> => Type.Optional(Type.String({ description })),
  int: (minimum: number, description: string): TOptional<TInteger> => Type.Optional(Type.Integer({ minimum, description })),
};

const Schema = Type.Object(
  {
    paths: FIELDS.list("Starting paths. Default: ['.']."),
    path: FIELDS.string("Alias for a single element of `paths`."),
    name: FIELDS.string("Filename glob (`-name`)."),
    iname: FIELDS.string("Case-insensitive filename glob (`-iname`)."),
    pathPattern: FIELDS.string("Path glob (`-path`)."),
    lname: FIELDS.string("Symlink target glob (`-lname`)."),
    ilname: FIELDS.string("Case-insensitive symlink target glob (`-ilname`)."),
    regex: FIELDS.string("Full-path regular expression (`-regex`)."),
    iregex: FIELDS.string("Case-insensitive full-path regex (`-iregex`)."),
    type: Type.Optional(
      Type.Union([
        Type.Literal("f"),
        Type.Literal("d"),
        Type.Literal("l"),
        Type.Literal("p"),
        Type.Literal("s"),
      ], {
        description: "Entry type (`-type`).",
      }),
    ),
    size: FIELDS.string("Size expression, e.g. +10k or -1M (`-size`)."),
    mtime: FIELDS.string("Modification age in days, e.g. +7 (`-mtime`)."),
    mmin: FIELDS.string("Modification age in minutes (`-mmin`)."),
    maxDepth: FIELDS.int(0, "Maximum depth (`-maxdepth`)."),
    minDepth: FIELDS.int(0, "Minimum depth (`-mindepth`)."),
    empty: FIELDS.bool("Empty files or directories (`-empty`)."),
    perm: FIELDS.string("Octal permission mode (`-perm`)."),
    uid: FIELDS.int(0, "Numeric owner uid (`-uid`)."),
    gid: FIELDS.int(0, "Numeric group gid (`-gid`)."),
    user: FIELDS.string("Owner name or uid (`-user`)."),
    group: FIELDS.string("Group name or gid (`-group`)."),
    links: FIELDS.string("Hard-link count expression, e.g. +1 (`-links`)."),
    inum: FIELDS.int(0, "Exact inode number (`-inum`)."),
    samefile: FIELDS.string("Same device and inode as this path (`-samefile`)."),
    fstype: FIELDS.string("Filesystem type, e.g. ext4, tmpfs, nfs (`-fstype`)."),
    newer: FIELDS.string("Only entries newer than this file (`-newer`)."),
    newerXY: FIELDS.string("GNU -newerXY expression as XY:path, e.g. mm:/tmp/ref."),
    printf: FIELDS.string("Per-match format string (`-printf`)."),
    follow: FIELDS.bool("Follow symlinks (`-L`)."),
    print0: FIELDS.bool("NUL-separated output (`-print0`)."),
    sort: FIELDS.bool("Sort results lexically. Default: true."),
    action: Type.Optional(
      Type.Union([
        Type.Literal("print"),
        Type.Literal("delete"),
        Type.Literal("trash"),
      ], {
        description:
          "What to do with matches. Default `print`. `delete`/`trash` are destructive and assert `fs_rm`/`fs_trash`; the starting directory itself is never removed.",
      }),
    ),
    recursive: FIELDS.bool("Delete matched directories recursively (`action: delete` only)."),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type MatchAction = "print" | "delete" | "trash";

interface Match {
  requested: string;
  full: string;
  stats: Awaited<ReturnType<typeof fs.lstat>>;
  root: string;
  depth: number;
  isRoot: boolean;
}

interface Scan extends ScanSettings<Input> {
  readonly ctx: RunContext;
}

let userMap: Map<string, number> | undefined;
let groupMap: Map<string, number> | undefined;

export const findTool: ToolSpec<Input> = {
  name: "find",
  description:
    "Find entries with Linux-like predicates: `-name`, `-iname`, `-path`, `-lname`, `-ilname`, " +
    "`-regex`, `-iregex`, `-type`, `-size`, `-mtime`, `-mmin`, `-maxdepth`, `-mindepth`, `-empty`, `-perm`, " +
    "`-uid`, `-gid`, `-user`, `-group`, `-links`, `-inum`, `-samefile`, `-fstype`, `-newer`, " +
    "`-newerXY`, `-printf`, `-L`, `-print0`. `action` can print, delete, or trash matches; " +
    "the starting directory itself is never removed.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: Input) : Promise<ToolResult> {
    const paths: string[] = pathsFrom(input) ?? ["."];
    const action: MatchAction = input.action ?? "print";
    assertActionCombination(input, action);
    const scan: Scan = { ctx, input, patterns: buildPatterns(input) };
    await resolveReferences(scan);

    const found: Match[] = [];
    for (const requested of paths) found.push(...await scanRoot(scan, requested));

    if (action !== "print") return await applyAction(scan, found, action);
    const results: string[] = await renderResults(found, scan);
    return printResults(results, input);
  },
};

/**
 * @param input -
 * @param action -
 */
function assertActionCombination(input: Input, action: MatchAction): void {
  if (action !== "print" && (input.printf !== undefined || input.print0 === true)) {
    throw new FsError("find action delete/trash cannot be combined with printf or print0.", "invalid");
  }
  if (input.recursive === true && action !== "delete") {
    throw new FsError("find recursive requires action: delete.", "invalid");
  }
}

/**
 * @param pattern -
 * @param options -
 * @returns
 */
function globFor(
  pattern: string | undefined,
  options: picomatch.PicomatchOptions,
): ((value: string) => boolean) | undefined {
  return pattern === undefined ? undefined : picomatch(pattern, options);
}

/**
 * @param input -
 * @returns
 */
function buildPatterns(input: Input): Patterns {
  return {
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
  };
}

/**
 * @param scan - Run context, tool input and resolved predicates.
 * @returns Resolves once reference predicates are filled in.
 */
async function resolveReferences(scan: Scan): Promise<void> {
  const { ctx, input, patterns } = scan;
  if (input.newer !== undefined) {
    const reference: Stats | BigIntStats = await referenceStats(ctx, input.newer);
    patterns.newer = num(reference.mtimeMs);
  }
  if (input.newerXY !== undefined) patterns.newerXY = await parseNewerXY(ctx, input.newerXY);
  if (input.samefile !== undefined) {
    const reference: Stats | BigIntStats = await referenceStats(ctx, input.samefile);
    patterns.samefile = { dev: num(reference.dev), ino: num(reference.ino) };
  }
  patterns.uid = input.uid ?? await resolveId(input.user, "user");
  patterns.gid = input.gid ?? await resolveId(input.group, "group");
}

/**
 * @param scan - Run context, tool input and resolved predicates.
 * @param requested - Requested root path.
 * @returns Matches below the root.
 */
async function scanRoot(scan: Scan, requested: string): Promise<Match[]> {
  const { ctx, input } = scan;
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  await ctx.permission.assert([{ target, boundary: target.full }]);
  const rootStats: Stats | BigIntStats = input.follow === true
    ? await ctx.sandbox.stat(target.full, requested)
    : await ctx.sandbox.lstat(target.full, requested);
  if (!rootStats.isDirectory() || input.maxDepth === 0) {
    const rootMatch: Match = {
      requested,
      full: target.full,
      stats: rootStats,
      root: target.full,
      depth: 0,
      isRoot: true,
    };
    return await matches(target.full, rootStats, scan) ? [rootMatch] : [];
  }
  const walkEntries: WalkEntry[] = await walkAll(target.full, {
    recursive: true,
    followSymlinks: input.follow === true,
    ...(input.maxDepth === undefined ? {} : { maxDepth: input.maxDepth }),
    includeHidden: true,
    signal: ctx.signal,
    concurrency: ctx.concurrency,
  });
  return walkedMatches(walkEntries, target.full, scan);
}

/**
 * @param walkEntries - Walked entries.
 * @param root - Scan root.
 * @param scan - Run context, tool input and resolved predicates.
 * @returns Matching entries.
 */
async function walkedMatches(
  walkEntries: WalkEntry[],
  root: string,
  scan: Scan,
): Promise<Match[]> {
  const found: Match[] = [];
  for (const entry of walkEntries) {
    const relative: string = path.relative(root, entry.path);
    const depth: number = relative.split(path.sep).length;
    if (scan.input.minDepth !== undefined && depth < scan.input.minDepth) continue;
    if (await matches(entry.path, entry.stats, scan)) {
      found.push({
        requested: entry.path,
        full: entry.path,
        stats: entry.stats,
        root,
        depth,
        isRoot: false,
      });
    }
  }
  return found;
}

/**
 * @param found -
 * @returns
 */
function removalTargets(found: Match[]): Match[] {
  const targets: Match[] = found
    .filter((match: Match) : boolean => !(match.isRoot && match.stats.isDirectory()))
    .sort((a: Match, b: Match) : number => b.depth - a.depth || a.full.localeCompare(b.full));
  return [...new Map(targets.map((match: Match) : [string, Match] => [match.full, match])).values()];
}

/**
 * @param scan - Run context, tool input and resolved predicates.
 * @param found - Matched entries.
 * @param action - Delete or trash action.
 * @returns Action result.
 */
async function applyAction(scan: Scan, found: Match[], action: MatchAction): Promise<ToolResult> {
  const { ctx, input } = scan;
  const unique: Match[] = removalTargets(found);
  if (unique.length === 0) {
    return textResult("", {
      found: found.length,
      action,
      ...(action === "delete" ? { removed: [] } : { trashed: [] }),
    });
  }
  const pathsToChange: string[] = unique.map((match: Match) : string => match.full);
  const result: ToolResult = action === "delete"
    ? await rmTool.run(
      { ...ctx, permission: ctx.permissionFor("fs_rm") },
      { paths: pathsToChange, recursive: input.recursive === true, force: true },
      {},
    )
    : await trashTool.run(
      { ...ctx, permission: ctx.permissionFor("fs_trash") },
      { paths: pathsToChange },
      {},
    );
  return textResult("", {
    found: found.length,
    action,
    ...result.metadata,
  });
}

/**
 * @param found - Matched entries.
 * @param scan - Run context, tool input and resolved predicates.
 * @returns Rendered and optionally sorted output lines.
 */
async function renderResults(found: Match[], scan: Scan): Promise<string[]> {
  const results: string[] = [];
  for (const match of found) {
    results.push(await renderMatch({
      display: match.requested,
      full: match.full,
      stats: match.stats,
      root: match.root,
      depth: match.depth,
      input: scan.input,
      patterns: scan.patterns,
    }),
    );
  }
  if (scan.input.sort !== false) results.sort((a: string, b: string) : number => a.localeCompare(b));
  return results;
}

/**
 * @param results -
 * @param input -
 * @returns
 */
function printResults(results: string[], input: Input): ToolResult {
  if (input.printf !== undefined) {
    return textResult(results.join(""), { found: results.length });
  }
  const separator: "\n" | "\0" = input.print0 === true ? "\0" : "\n";
  const text: string = results.length === 0 ? "" : results.join(separator) + separator;
  return textResult(text, { found: results.length });
}

/**
 * @param ctx -
 * @param reference -
 * @returns
 */
async function referenceStats(
  ctx: Parameters<ToolSpec<Input>["run"]>[0],
  reference: string,
): Promise<Awaited<ReturnType<typeof fs.lstat>>> {
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(reference, { allowRoot: true });
  await ctx.permission.assert([{ target, boundary: target.full }]);
  return ctx.sandbox.lstat(target.full, reference);
}

/**
 * @param ctx -
 * @param expression -
 * @returns
 */
async function parseNewerXY(
  ctx: Parameters<ToolSpec<Input>["run"]>[0],
  expression: string,
): Promise<NewerXY> {
  const match: RegExpExecArray | null = /^([acmB])([acmB]):(.+)$/.exec(expression);
  if (match === null) throw new FsError("newerXY must look like mm:/path.", "invalid");
  const reference: Stats | BigIntStats = await referenceStats(ctx, String(match[3]));
  return {
    x: match[1] as NewerXY["x"],
    y: match[2] as NewerXY["y"],
    value: timeValue(reference, match[2] as NewerXY["y"]),
  };
}

/**
 * @param value -
 * @param kind -
 * @returns
 */
async function resolveId(value: string | undefined, kind: "user" | "group"): Promise<number | null | undefined> {
  if (value === undefined) return undefined;
  if (/^\d+$/.test(value)) return Number(value);
  const map: Map<string, number> = await loadNameCache(kind);
  return map.get(value) ?? null;
}

/**
 * Loads a passwd/group style name-to-id map.
 *
 * @param file - Source file.
 * @returns The parsed map.
 */
async function loadNameMap(file: string): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const text: string = await fs.readFile(file, "utf8").catch(() : string => "");
  for (const line of text.split("\n")) {
    const fields: string[] = line.split(":");
    const nameField: string | undefined = fields[0];
    if (fields.length > 2 && nameField !== undefined) map.set(nameField, Number(fields[2]));
  }
  return map;
}

/**
 * Loads and caches the passwd or group map.
 *
 * @param kind - Which name map to load.
 * @returns The cached map.
 */
async function loadNameCache(kind: "user" | "group"): Promise<Map<string, number>> {
  if (kind === "user") {
    userMap ??= await loadNameMap("/etc/passwd");
    return userMap;
  }
  groupMap ??= await loadNameMap("/etc/group");
  return groupMap;
}
