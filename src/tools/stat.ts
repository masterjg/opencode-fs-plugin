import { Type, type Static } from "@sinclair/typebox";
import { fs, getRuntime, type Runtime } from "../core/runtime.js";
import type { BigIntStats, Stats, StatsFs } from "node:fs";
import { requiredPaths } from "../core/aliases.js";
import { fromErrno } from "../core/errors.js";
import { lookupGroup, lookupUser, modeString, num, typeName } from "../core/fsutil.js";
import { formatOctalMode } from "../core/mode.js";
import { closedObject } from "../core/text-tool.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema = closedObject({ paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { minItems: 1 })), path: Type.Optional(Type.String({ description: "Alias for a single element of `paths`." })), follow: Type.Optional(Type.Boolean({ description: "Follow symlinks (`-L`)." })), format: Type.Optional(Type.String({ description: "printf-style format string (`-c`, `--printf`)." })), terse: Type.Optional(Type.Boolean({ description: "Terse single-line output (`-t`)." })), filesystem: Type.Optional(Type.Boolean({ description: "Show filesystem status (`-f`)." })) });

type Input = Static<typeof Schema>;

type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

interface StatView { readonly input: Input; readonly requested: string; readonly full: string; readonly stats: FileStats; readonly link: string | undefined; }

/**
 * Renders file or filesystem status for every requested path.
 *
 * @param ctx - Run context.
 * @param input - Tool input.
 * @returns Joined status blocks.
 */
const run = async ({ ctx, input }: { ctx: RunContext; input: Input }): Promise<ToolResult> => {
  const blocks: string[] = [];
  const paths: string[] = requiredPaths(input, "stat");
  for (const requested of paths) {
    const target: ResolvedTarget = input.follow === true ? await ctx.sandbox.resolveFollow(requested) : await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    await ctx.permission.assert([{ target, boundary: target.full }]);
    if (input.filesystem === true) { blocks.push(await formatFilesystem(requested, target.full)); continue; }
    const stats: Stats | BigIntStats = input.follow === true ? await ctx.sandbox.stat(target.full, requested) : await ctx.sandbox.lstat(target.full, requested);
    const link: string | undefined = await readLink({ full: target.full, stats });
    blocks.push(await formatEntry({ input, requested, full: target.full, stats, link }));
  }
  return textResult(blocks.join("\n"), { paths });
};

export const statTool = { schema: Schema, name: "stat", description: "Display file or filesystem status with Linux `stat` semantics (`-L`, `-c`, `-t`, `-f`). Supports common and extended tokens for path, size, type, mode, owner, times, birth time, device, inode, mount point, filesystem type and SELinux context.", pipeable: false, mutates: false, run: async (ctx: RunContext, input: Input): Promise<ToolResult> => await run({ ctx, input }) } satisfies ToolSpec<Input>;

/**
 * Reads a symlink target when the entry is a link.
 *
 * @param path - Entry path and stats.
 * @returns Link target, or undefined.
 */
async function readLink(path: Pick<StatView, "full" | "stats">): Promise<string | undefined> {
  if (!path.stats.isSymbolicLink()) return undefined;
  return await fs.readlink(path.full).catch((): undefined => undefined);
}

/**
 * Renders one entry with the requested formatter.
 *
 * @param view - Requested path, resolved path, stats and link target.
 * @returns Formatted output.
 */
async function formatEntry(view: StatView): Promise<string> {
  return view.input.format !== undefined ? renderFormat(view.input.format, await formatValues(view)) : view.input.terse === true ? terseFormat(view) : await defaultFormat(view);
}

/**
 * Renders the default multi-line format.
 *
 * @param view - Requested path, stats and link target.
 * @returns Default multi-line output.
 */
async function defaultFormat(view: StatView): Promise<string> {
  const { requested, stats, link } = view;
  const user: string = await lookupUser(num(stats.uid));
  const group: string = await lookupGroup(num(stats.gid));
  const name: string = link === undefined ? `'${requested}'` : `'${requested}' -> '${link}'`;
  const birth: string = stats.birthtimeMs === 0 ? "-" : stats.birthtime.toISOString();
  return [
    `  File: ${name}`,
    `  Size: ${String(num(stats.size))}\tBlocks: ${String(num(stats.blocks))}\tIO Block: ${String(num(stats.blksize))}  ${typeName(stats)}`,
    `Device: ${String(num(stats.dev))}\tInode: ${String(num(stats.ino))}\tLinks: ${String(num(stats.nlink))}`,
    `Access: (${formatOctalMode(num(stats.mode))}/${modeString(stats)})  Uid: (${String(num(stats.uid))}/${user})   Gid: (${String(num(stats.gid))}/${group})`,
    `Access: ${stats.atime.toISOString()}`,
    `Modify: ${stats.mtime.toISOString()}`,
    `Change: ${stats.ctime.toISOString()}`,
    ` Birth: ${birth}`,
  ].join("\n");
}

/**
 * Builds the custom-format token map.
 *
 * @param view - Requested path, resolved path, stats and link target.
 * @returns Format token values.
 */
async function formatValues(view: StatView): Promise<Record<string, string>> {
  const { full, requested, stats, link } = view;
  return {
    n: requested, N: link === undefined ? `'${requested}'` : `'${requested}' -> '${link}'`,
    s: String(num(stats.size)), F: typeName(stats), a: (num(stats.mode) & 0o7777).toString(8), A: modeString(stats), f: num(stats.mode).toString(16),
    u: String(num(stats.uid)), U: await lookupUser(num(stats.uid)), g: String(num(stats.gid)), G: await lookupGroup(num(stats.gid)),
    d: String(num(stats.dev)), i: String(num(stats.ino)), h: String(num(stats.nlink)), b: String(num(stats.blocks)), B: String(num(stats.blksize)), o: String(num(stats.blksize)),
    m: await mountPoint(full), r: num(stats.rdev).toString(16),
    x: stats.atime.toISOString(), X: String(Math.floor(num(stats.atimeMs) / 1000)),
    y: stats.mtime.toISOString(), Y: String(Math.floor(num(stats.mtimeMs) / 1000)),
    z: stats.ctime.toISOString(), Z: String(Math.floor(num(stats.ctimeMs) / 1000)),
    w: stats.birthtimeMs === 0 ? "-" : stats.birthtime.toISOString(), W: String(Math.floor(num(stats.birthtimeMs) / 1000)),
    t: Math.floor(num(stats.rdev) / 256).toString(16), T: (num(stats.rdev) % 256).toString(16), C: "?", L: full,
  };
}

/**
 * Expands one printf-style format string.
 *
 * @param format - Format string.
 * @param values - Token values.
 * @returns Expanded text.
 */
function renderFormat(format: string, values: Record<string, string>): string {
  return format.replaceAll(/\\([\s\S])|%([\s\S])?/g, (_match: string, escaped: string | undefined, token: string | undefined): string => {
    if (escaped !== undefined) return decodeEscape(escaped);
    if (token === undefined || token === "%") return "%";
    return values[token] ?? `%${token}`;
  });
}

/**
 * Decodes one backslash escape.
 *
 * @param escaped - Escaped character, or undefined at the end.
 * @returns Decoded text.
 */
function decodeEscape(escaped: string | undefined): string {
  return escaped === "n" ? "\n" : escaped === "t" ? "\t" : escaped === "\\" ? "\\" : `\\${escaped ?? ""}`;
}

/**
 * Renders the terse single-line format.
 *
 * @param view - Requested path and stats.
 * @returns One space-separated line.
 */
function terseFormat(view: StatView): string {
  const { requested, stats } = view;
  return [requested, num(stats.size), num(stats.blocks), num(stats.mode).toString(16), num(stats.uid), num(stats.gid), num(stats.dev), num(stats.ino), num(stats.nlink), num(stats.rdev).toString(16), Math.floor(num(stats.atimeMs) / 1000), Math.floor(num(stats.mtimeMs) / 1000), Math.floor(num(stats.ctimeMs) / 1000), Math.floor(num(stats.birthtimeMs) / 1000), num(stats.blksize)].join(" ");
}

const mountPointCache: WeakMap<Runtime, Promise<string[]>> = new WeakMap<Runtime, Promise<string[]>>();

/**
 * Resolves the mount point containing a path.
 *
 * @param full - Absolute path.
 * @returns Deepest covering mount point.
 */
async function mountPoint(full: string): Promise<string> {
  const runtime: Runtime = getRuntime();
  const pending: Promise<string[]> = mountPointCache.get(runtime) ?? loadMountPoints();
  mountPointCache.set(runtime, pending);
  let best: string = "/";
  for (const point of await pending) if ((full === point || full.startsWith(point === "/" ? "/" : `${point}/`)) && point.length > best.length) best = point;
  return best;
}

/**
 * Reads and decodes the mount table.
 *
 * @returns Mount point list.
 */
async function loadMountPoints(): Promise<string[]> {
  const text: string = await fs.readFile("/proc/self/mountinfo", "utf8").catch((): string => "");
  return text.split("\n").flatMap((line: string): string[] => {
    const point: string | undefined = line.split(" ")[4];
    return point === undefined ? [] : [point.replaceAll(/\\([0-7]{3})/g, (_match: string, octal: string): string => String.fromCharCode(Number.parseInt(octal, 8)))];
  });
}

/**
 * Renders filesystem status for one path.
 *
 * @param requested - Requested path.
 * @param full - Resolved path.
 * @returns Filesystem status block.
 */
async function formatFilesystem(requested: string, full: string): Promise<string> {
  const stats: StatsFs = await fs.statfs(full).catch((error: unknown): never => { throw fromErrno(error, "access"); });
  return [
    `  File: "${requested}"`,
    `    ID: ${num(stats.type).toString(16)} Namelen: 255 Type: ${num(stats.type).toString(16)}`,
    `Block size: ${String(num(stats.bsize))}       Fundamental block size: ${String(num(stats.bsize))}`,
    `Blocks: Total: ${String(num(stats.blocks))} Free: ${String(num(stats.bfree))} Available: ${String(num(stats.bavail))}`,
    `Inodes: Total: ${String(num(stats.files))} Free: ${String(num(stats.ffree))}`,
  ].join("\n");
}
