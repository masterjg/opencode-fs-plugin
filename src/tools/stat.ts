import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import type { BigIntStats, Stats, StatsFs } from "node:fs";
import { requiredPaths } from "../core/aliases.js";
import { fromErrno } from "../core/errors.js";
import { lookupGroup, lookupUser, modeString, num, typeName } from "../core/fsutil.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; path: TOptional<TString>; follow: TOptional<TBoolean>; format: TOptional<TString>; terse: TOptional<TBoolean>; filesystem: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { minItems: 1 })),
    path: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `paths`." })),
    follow: Type.Optional(Type.Boolean({ description: "Follow symlinks (`-L`)." })),
    format: Type.Optional(Type.String({ description: "printf-style format string (`-c`, `--printf`)." })),
    terse: Type.Optional(Type.Boolean({ description: "Terse single-line output (`-t`)." })),
    filesystem: Type.Optional(Type.Boolean({ description: "Show filesystem status (`-f`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

export const statTool: ToolSpec<Input> = {
  name: "stat",
  description:
    "Display file or filesystem status with Linux `stat` semantics (`-L`, `-c`, `-t`, `-f`). " +
    "Supports common and extended tokens for path, size, type, mode, owner, times, birth time, " +
    "device, inode, mount point, filesystem type and SELinux context.",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; path?: string; follow?: boolean; format?: string; terse?: boolean; filesystem?: boolean; }) : Promise<ToolResult> {
    const blocks: string[] = [];
    const paths: string[] = requiredPaths(input, "stat");
    for (const requested of paths) {
      const target: ResolvedTarget = await resolveStatTarget(
        ctx,
        requested,
        input.follow === true,
      );
      await ctx.permission.assert([{ target, boundary: target.full }]);
      if (input.filesystem === true) {
        blocks.push(await formatFilesystem(requested, target.full));
        continue;
      }
      const stats: Stats | BigIntStats = await statEntry(
        ctx,
        target.full,
        requested,
        input.follow === true,
      );
      const link: string | undefined = await readLink(stats, target.full);
      blocks.push(await formatEntry(
        input,
        requested,
        target.full,
        stats,
        link,
      ));
    }
    return textResult(blocks.join("\n"), { paths });
  },
};

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @param {boolean} follow
 * @returns {Promise<ResolvedTarget>}
 */
function resolveStatTarget(ctx: RunContext, requested: string, follow: boolean): Promise<ResolvedTarget> {
  return follow
    ? ctx.sandbox.resolveFollow(requested)
    : ctx.sandbox.resolveExisting(requested, { allowRoot: true });
}

/**
 * @param {RunContext} ctx
 * @param {string} full
 * @param {string} requested
 * @param {boolean} follow
 * @returns {Promise<Stats | BigIntStats>}
 */
function statEntry(ctx: RunContext, full: string, requested: string, follow: boolean): Promise<Stats | BigIntStats> {
  return follow
    ? ctx.sandbox.stat(full, requested)
    : ctx.sandbox.lstat(full, requested);
}

/**
 * @param {BigIntStats | Stats} stats
 * @param {string} full
 * @returns {Promise<string | undefined>}
 */
async function readLink(stats: Stats | BigIntStats, full: string): Promise<string | undefined> {
  return stats.isSymbolicLink() ? await fs.readlink(full).catch(() : undefined => undefined) : undefined;
}

/**
 * @param {Input} input
 * @param {string} requested
 * @param {string} full
 * @param {FileStats} stats
 * @param {string | undefined} link
 * @returns {Promise<string>}
 */
async function formatEntry(
  input: Input,
  requested: string,
  full: string,
  stats: FileStats,
  link: string | undefined,
): Promise<string> {
  if (input.format !== undefined) {
    return customFormat(
      input.format,
      requested,
      full,
      stats,
      link,
    );
  }
  return input.terse === true
    ? terseFormat(requested, stats)
    : defaultFormat(
      requested,
      stats,
      link,
    );
}

/**
 * @param {string} requested
 * @param {FileStats} stats
 * @param {string | undefined} link
 * @returns {Promise<string>}
 */
async function defaultFormat(
  requested: string,
  stats: FileStats,
  link: string | undefined,
): Promise<string> {
  const user: string = await lookupUser(num(stats.uid));
  const group: string = await lookupGroup(num(stats.gid));
  const name: string = link === undefined ? `'${requested}'` : `'${requested}' -> '${link}'`;
  const birth: string = stats.birthtimeMs === 0 ? "-" : stats.birthtime.toISOString();
  const lines: string[] = [
    `  File: ${name}`,
    `  Size: ${String(num(stats.size))}\tBlocks: ${String(num(stats.blocks))}\tIO Block: ${String(num(stats.blksize))}  ${typeName(stats)}`,
    `Device: ${String(num(stats.dev))}\tInode: ${String(num(stats.ino))}\tLinks: ${String(num(stats.nlink))}`,
    `Access: (${(num(stats.mode) & 0o7777).toString(8).padStart(4, "0")}/${modeString(stats)})  Uid: (${String(num(stats.uid))}/${user})   Gid: (${String(num(stats.gid))}/${group})`,
    `Access: ${stats.atime.toISOString()}`,
    `Modify: ${stats.mtime.toISOString()}`,
    `Change: ${stats.ctime.toISOString()}`,
    ` Birth: ${birth}`,
  ];
  return lines.join("\n");
}

/**
 * @param {string} format
 * @param {string} requested
 * @param {string} full
 * @param {FileStats} stats
 * @param {string | undefined} link
 * @returns {Promise<string>}
 */
async function customFormat(
  format: string,
  requested: string,
  full: string,
  stats: FileStats,
  link: string | undefined,
): Promise<string> {
  const values: Record<string, string> = await formatValues(
    full,
    requested,
    stats,
    link,
  );
  return renderFormat(format, values);
}

/**
 * @param {string} full
 * @param {string} requested
 * @param {FileStats} stats
 * @param {string | undefined} link
 * @returns {Promise<Record<string, string>>}
 */
async function formatValues(
  full: string,
  requested: string,
  stats: FileStats,
  link: string | undefined,
): Promise<Record<string, string>> {
  return {
    n: requested,
    N: link === undefined ? `'${requested}'` : `'${requested}' -> '${link}'`,
    s: String(num(stats.size)),
    F: typeName(stats),
    a: (num(stats.mode) & 0o7777).toString(8),
    A: modeString(stats),
    f: num(stats.mode).toString(16),
    u: String(num(stats.uid)),
    U: await lookupUser(num(stats.uid)),
    g: String(num(stats.gid)),
    G: await lookupGroup(num(stats.gid)),
    d: String(num(stats.dev)),
    i: String(num(stats.ino)),
    h: String(num(stats.nlink)),
    b: String(num(stats.blocks)),
    B: String(num(stats.blksize)),
    o: String(num(stats.blksize)),
    m: await mountPoint(full),
    r: num(stats.rdev).toString(16),
    x: stats.atime.toISOString(),
    X: String(Math.floor(num(stats.atimeMs) / 1000)),
    y: stats.mtime.toISOString(),
    Y: String(Math.floor(num(stats.mtimeMs) / 1000)),
    z: stats.ctime.toISOString(),
    Z: String(Math.floor(num(stats.ctimeMs) / 1000)),
    w: stats.birthtimeMs === 0 ? "-" : stats.birthtime.toISOString(),
    W: String(Math.floor(num(stats.birthtimeMs) / 1000)),
    t: Math.floor(num(stats.rdev) / 256).toString(16),
    T: (num(stats.rdev) % 256).toString(16),
    C: "?",
    L: full,
  };
}

/**
 * @param {string} format
 * @param {Record<string, string>} values
 * @returns {string}
 */
function renderFormat(format: string, values: Record<string, string>): string {
  let output: string = "";
  for (let index: number = 0; index < format.length; index++) {
    const char: string = format.charAt(index);
    if (char === "\\") {
      const escaped: string | undefined = format[++index];
      output += decodeEscape(escaped);
      continue;
    }
    if (char !== "%") {
      output += char;
      continue;
    }
    const next: string | undefined = format[++index];
    if (next === undefined) {
      output += "%";
      break;
    }
    if (next === "%") output += "%";
    else output += values[next] ?? `%${next}`;
  }
  return output;
}

/**
 * @param {string | undefined} escaped
 * @returns {string}
 */
function decodeEscape(escaped: string | undefined): string {
  return escaped === "n" ? "\n" : escaped === "t" ? "\t" : escaped === "\\" ? "\\" : `\\${escaped ?? ""}`;
}

/**
 * @param {string} requested
 * @param {FileStats} stats
 * @returns {string}
 */
function terseFormat(
  requested: string,
  stats: FileStats,
): string {
  return [
    requested,
    num(stats.size),
    num(stats.blocks),
    num(stats.mode).toString(16),
    num(stats.uid),
    num(stats.gid),
    num(stats.dev),
    num(stats.ino),
    num(stats.nlink),
    num(stats.rdev).toString(16),
    Math.floor(num(stats.atimeMs) / 1000),
    Math.floor(num(stats.mtimeMs) / 1000),
    Math.floor(num(stats.ctimeMs) / 1000),
    Math.floor(num(stats.birthtimeMs) / 1000),
    num(stats.blksize),
  ].join(" ");
}

let mountPoints: string[] | undefined;

/**
 * @param {string} full
 * @returns {Promise<string>}
 */
async function mountPoint(full: string): Promise<string> {
  mountPoints ??= await loadMountPoints();
  let best: string = "/";
  for (const point of mountPoints) {
    if (covers(full, point)) {
      if (point.length > best.length) best = point;
    }
  }
  return best;
}

/**
 * @returns {Promise<string[]>}
 */
async function loadMountPoints(): Promise<string[]> {
  const points: string[] = [];
  const text: string = await fs.readFile("/proc/self/mountinfo", "utf8").catch(() : string => "");
  const lines: string[] = text.split("\n");
  for (const line of lines) {
    const point: string | undefined = line.split(" ")[4];
    if (point !== undefined) {
      points.push(point.replaceAll(/\\([0-7]{3})/g, (_match: string, octal: string) : string =>
        String.fromCharCode(Number.parseInt(octal, 8))));
    }
  }
  return points;
}

/**
 * @param {string} full
 * @param {string} point
 * @returns {boolean}
 */
function covers(full: string, point: string): boolean {
  return full === point || full.startsWith(point === "/" ? "/" : `${point}/`);
}

/**
 * @param {string} requested
 * @param {string} full
 * @returns {Promise<string>}
 */
async function formatFilesystem(requested: string, full: string): Promise<string> {
  let stats: StatsFs;
  try {
    stats = await fs.statfs(full);
  } catch (error: unknown) {
    throw fromErrno(error, "access");
  }
  return [
    `  File: "${requested}"`,
    `    ID: ${num(stats.type).toString(16)} Namelen: 255 Type: ${num(stats.type).toString(16)}`,
    `Block size: ${String(num(stats.bsize))}       Fundamental block size: ${String(num(stats.bsize))}`,
    `Blocks: Total: ${String(num(stats.blocks))} Free: ${String(num(stats.bfree))} Available: ${String(num(stats.bavail))}`,
    `Inodes: Total: ${String(num(stats.files))} Free: ${String(num(stats.ffree))}`,
  ].join("\n");
}
