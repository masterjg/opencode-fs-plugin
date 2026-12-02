import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { pathsFrom } from "../core/aliases.js";
import { FsError } from "../core/errors.js";
import { num, walkAll } from "../core/fsutil.js";
import { textResult, type ToolSpec } from "../core/types.js";
import { matches, renderMatch, timeValue } from "./find-match.js";
import type { NewerXY, Patterns } from "./find-match.js";
import { rmTool } from "./rm.js";
import { trashTool } from "./trash.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; path: TOptional<TString>; name: TOptional<TString>; iname: TOptional<TString>; pathPattern: TOptional<TString>; lname: TOptional<TString>; ilname: TOptional<TString>; regex: TOptional<TString>; iregex: TOptional<TString>; type: TOptional<TUnion<[
  TLiteral<"f">,
  TLiteral<"d">,
  TLiteral<"l">,
  TLiteral<"p">,
  TLiteral<"s">,
]>>; size: TOptional<TString>; mtime: TOptional<TString>; mmin: TOptional<TString>; maxDepth: TOptional<TInteger>; minDepth: TOptional<TInteger>; empty: TOptional<TBoolean>; perm: TOptional<TString>; uid: TOptional<TInteger>; gid: TOptional<TInteger>; user: TOptional<TString>; group: TOptional<TString>; links: TOptional<TString>; inum: TOptional<TInteger>; samefile: TOptional<TString>; fstype: TOptional<TString>; newer: TOptional<TString>; newerXY: TOptional<TString>; printf: TOptional<TString>; follow: TOptional<TBoolean>; print0: TOptional<TBoolean>; sort: TOptional<TBoolean>; action: TOptional<TUnion<[
  TLiteral<"print">,
  TLiteral<"delete">,
  TLiteral<"trash">,
]>>; recursive: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Starting paths. Default: ['.']." })),
    path: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `paths`." })),
    name: Type.Optional(Type.String({ description: "Filename glob (`-name`)." })),
    iname: Type.Optional(Type.String({ description: "Case-insensitive filename glob (`-iname`)." })),
    pathPattern: Type.Optional(Type.String({ description: "Path glob (`-path`)." })),
    lname: Type.Optional(Type.String({ description: "Symlink target glob (`-lname`)." })),
    ilname: Type.Optional(Type.String({ description: "Case-insensitive symlink target glob (`-ilname`)." })),
    regex: Type.Optional(Type.String({ description: "Full-path regular expression (`-regex`)." })),
    iregex: Type.Optional(Type.String({ description: "Case-insensitive full-path regex (`-iregex`)." })),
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
    size: Type.Optional(Type.String({ description: "Size expression, e.g. +10k or -1M (`-size`)." })),
    mtime: Type.Optional(Type.String({ description: "Modification age in days, e.g. +7 (`-mtime`)." })),
    mmin: Type.Optional(Type.String({ description: "Modification age in minutes (`-mmin`)." })),
    maxDepth: Type.Optional(Type.Integer({ minimum: 0, description: "Maximum depth (`-maxdepth`)." })),
    minDepth: Type.Optional(Type.Integer({ minimum: 0, description: "Minimum depth (`-mindepth`)." })),
    empty: Type.Optional(Type.Boolean({ description: "Empty files or directories (`-empty`)." })),
    perm: Type.Optional(Type.String({ description: "Octal permission mode (`-perm`)." })),
    uid: Type.Optional(Type.Integer({ minimum: 0, description: "Numeric owner uid (`-uid`)." })),
    gid: Type.Optional(Type.Integer({ minimum: 0, description: "Numeric group gid (`-gid`)." })),
    user: Type.Optional(Type.String({ description: "Owner name or uid (`-user`)." })),
    group: Type.Optional(Type.String({ description: "Group name or gid (`-group`)." })),
    links: Type.Optional(Type.String({ description: "Hard-link count expression, e.g. +1 (`-links`)." })),
    inum: Type.Optional(Type.Integer({ minimum: 0, description: "Exact inode number (`-inum`)." })),
    samefile: Type.Optional(Type.String({ description: "Same device and inode as this path (`-samefile`)." })),
    fstype: Type.Optional(Type.String({ description: "Filesystem type, e.g. ext4, tmpfs, nfs (`-fstype`)." })),
    newer: Type.Optional(Type.String({ description: "Only entries newer than this file (`-newer`)." })),
    newerXY: Type.Optional(Type.String({ description: "GNU -newerXY expression as XY:path, e.g. mm:/tmp/ref." })),
    printf: Type.Optional(Type.String({ description: "Per-match format string (`-printf`)." })),
    follow: Type.Optional(Type.Boolean({ description: "Follow symlinks (`-L`)." })),
    print0: Type.Optional(Type.Boolean({ description: "NUL-separated output (`-print0`)." })),
    sort: Type.Optional(Type.Boolean({ description: "Sort results lexically. Default: true." })),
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
    recursive: Type.Optional(
      Type.Boolean({ description: "Delete matched directories recursively (`action: delete` only)." }),
    ),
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
  async run(ctx: RunContext, input: { recursive?: boolean; sort?: boolean; name?: string; type?: "f" | "d" | "l" | "p" | "s"; empty?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; size?: string; mtime?: string; mmin?: string; minDepth?: number; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }) : Promise<ToolResult> {
    const paths: string[] = pathsFrom(input) ?? ["."];
    const action: MatchAction = input.action ?? "print";
    assertActionCombination(input, action);
    const patterns: Patterns = buildPatterns(input);
    await resolveReferences(
      ctx,
      input,
      patterns,
    );

    const found: Match[] = [];
    for (const requested of paths) {
      found.push(...await scanRoot(
        ctx,
        input,
        patterns,
        requested,
      ));
    }

    if (action !== "print") {
      return await applyAction(
        ctx,
        found,
        action,
        input,
      );
    }
    const results: string[] = await renderResults(
      found,
      input,
      patterns,
    );
    return printResults(results, input);
  },
};

/**
 * @param {Input} input
 * @param {MatchAction} action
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
 * @param {string | undefined} pattern
 * @param {picomatch.PicomatchOptions} options
 * @returns {((value: string) => boolean) | undefined}
 */
function globFor(
  pattern: string | undefined,
  options: picomatch.PicomatchOptions,
): ((value: string) => boolean) | undefined {
  return pattern === undefined ? undefined : picomatch(pattern, options);
}

/**
 * @param {Input} input
 * @returns {Patterns}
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
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {Patterns} patterns
 * @returns {Promise<void>}
 */
async function resolveReferences(ctx: RunContext, input: Input, patterns: Patterns): Promise<void> {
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
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {Patterns} patterns
 * @param {string} requested
 * @returns {Promise<Match[]>}
 */
async function scanRoot(
  ctx: RunContext,
  input: Input,
  patterns: Patterns,
  requested: string,
): Promise<Match[]> {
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
    return await matches(
      target.full,
      rootStats,
      input,
      patterns,
      0,
    ) ? [rootMatch] : [];
  }
  const walkEntries: WalkEntry[] = await walkAll(target.full, {
    recursive: true,
    followSymlinks: input.follow === true,
    ...(input.maxDepth === undefined ? {} : { maxDepth: input.maxDepth }),
    includeHidden: true,
    signal: ctx.signal,
    concurrency: ctx.concurrency,
  });
  return walkedMatches(
    walkEntries,
    target.full,
    input,
    patterns,
  );
}

/**
 * @param {WalkEntry[]} walkEntries
 * @param {string} root
 * @param {Input} input
 * @param {Patterns} patterns
 * @returns {Promise<Match[]>}
 */
async function walkedMatches(
  walkEntries: WalkEntry[],
  root: string,
  input: Input,
  patterns: Patterns,
): Promise<Match[]> {
  const found: Match[] = [];
  for (const entry of walkEntries) {
    const relative: string = path.relative(root, entry.path);
    const depth: number = relative.split(path.sep).length;
    if (input.minDepth !== undefined && depth < input.minDepth) continue;
    if (await matches(
      entry.path,
      entry.stats,
      input,
      patterns,
      depth,
    )) {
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
 * @param {Match[]} found
 * @returns {Match[]}
 */
function removalTargets(found: Match[]): Match[] {
  const targets: Match[] = found
    .filter((match: Match) : boolean => !(match.isRoot && match.stats.isDirectory()))
    .sort((a: Match, b: Match) : number => b.depth - a.depth || a.full.localeCompare(b.full));
  return [...new Map(targets.map((match: Match) : [string, Match] => [match.full, match])).values()];
}

/**
 * @param {RunContext} ctx
 * @param {Match[]} found
 * @param {MatchAction} action
 * @param {Input} input
 * @returns {Promise<ToolResult>}
 */
async function applyAction(
  ctx: RunContext,
  found: Match[],
  action: MatchAction,
  input: Input,
): Promise<ToolResult> {
  const unique: Match[] = removalTargets(found);
  if (unique.length === 0) {
    return textResult("", {
      found: found.length,
      action,
      ...(action === "delete" ? { removed: [] } : { trashed: [] }),
    });
  }
  const pathsToChange: string[] = unique.map((match: Match) : string => match.full);
  if (action === "delete") {
    const result: ToolResult = await rmTool.run(
      { ...ctx, permission: ctx.permissionFor("fs_rm") },
      {
        paths: pathsToChange,
        recursive: input.recursive === true,
        force: true,
      },
      {},
    );
    return textResult("", {
      found: found.length,
      action,
      ...result.metadata,
    });
  }
  const result: ToolResult = await trashTool.run(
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
 * @param {Match[]} found
 * @param {Input} input
 * @param {Patterns} patterns
 * @returns {Promise<string[]>}
 */
async function renderResults(found: Match[], input: Input, patterns: Patterns): Promise<string[]> {
  const results: string[] = [];
  for (const match of found) {
    results.push(await renderMatch(
      match.requested,
      match.full,
      match.stats,
      input,
      patterns,
      match.root,
      match.depth,
    ),
    );
  }
  if (input.sort !== false) results.sort((a: string, b: string) : number => a.localeCompare(b));
  return results;
}

/**
 * @param {string[]} results
 * @param {Input} input
 * @returns {ToolResult}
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
 * @param {Parameters<ToolSpec<Input>["run"]>[0]} ctx
 * @param {string} reference
 * @returns {Promise<Awaited<ReturnType<typeof fs.lstat>>>}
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
 * @param {Parameters<ToolSpec<Input>["run"]>[0]} ctx
 * @param {string} expression
 * @returns {Promise<NewerXY>}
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
 * @param {string | undefined} value
 * @param {"group" | "user"} kind
 * @returns {Promise<number | null | undefined>}
 */
async function resolveId(value: string | undefined, kind: "user" | "group"): Promise<number | null | undefined> {
  if (value === undefined) return undefined;
  if (/^\d+$/.test(value)) return Number(value);
  const map: Map<string, number> = kind === "user" ? await loadUserMap() : await loadGroupMap();
  return map.get(value) ?? null;
}

/**
 * @returns {Promise<Map<string, number>>}
 */
async function loadUserMap(): Promise<Map<string, number>> {
  if (userMap !== undefined) return userMap;
  userMap = new Map();
  const text: string = await fs.readFile("/etc/passwd", "utf8").catch(() : string => "");
  const lines: string[] = text.split("\n");
  for (const line of lines) {
    const fields: string[] = line.split(":");
    const nameField: string | undefined = fields[0];
    if (fields.length > 2 && nameField !== undefined) userMap.set(nameField, Number(fields[2]));
  }
  return userMap;
}

/**
 * @returns {Promise<Map<string, number>>}
 */
async function loadGroupMap(): Promise<Map<string, number>> {
  if (groupMap !== undefined) return groupMap;
  groupMap = new Map();
  const text: string = await fs.readFile("/etc/group", "utf8").catch(() : string => "");
  const lines: string[] = text.split("\n");
  for (const line of lines) {
    const fields: string[] = line.split(":");
    const nameField: string | undefined = fields[0];
    if (fields.length > 2 && nameField !== undefined) groupMap.set(nameField, Number(fields[2]));
  }
  return groupMap;
}
