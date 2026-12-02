import { Type } from "@sinclair/typebox";
import type { Static, TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import type * as fs from "node:fs/promises";
import type { BigIntStats, Stats } from "node:fs";
import { num, walkAll } from "../core/fsutil.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { WalkEntry } from "../core/fsutil.js";
import { closedObject, flagField, readTool } from "./cp.js";
import { formatSize } from "./df.js";
import { checkPath, type CheckedPath } from "./mountpoint.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TOptional<TArray<TString>>; summarize: TOptional<TBoolean>; all: TOptional<TBoolean>; human: TOptional<TBoolean>; total: TOptional<TBoolean>; maxDepth: TOptional<TInteger>; follow: TOptional<TBoolean>; oneFileSystem: TOptional<TBoolean>; }> = closedObject({ paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Paths to measure. Default: ['.']." })), summarize: flagField("Only print a total per argument (`-s`)."), all: flagField("Print every file, not just directories (`-a`)."), human: flagField("Human-readable sizes (`-h`)."), total: flagField("Print a grand total (`-c`)."), maxDepth: Type.Optional(Type.Integer({ minimum: 0, description: "Maximum recursion depth (`-d`)." })), follow: flagField("Follow symlinks (`-L`)."), oneFileSystem: flagField("Stay on the starting filesystem (`-x`).") });
export const duTool: ToolSpec<Input> = readTool<Input>("du", "Estimate file and directory space usage with Linux `du` semantics (`-s`, `-a`, `-h`, `-c`, `-d`, `-L`, `-x`). Hard links are counted once.", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  const rows: Row[] = [];
  const paths: string[] = input.paths ?? ["."];
  let grand: number = 0;
  for (const requested of paths) {
    const measured: Measured = await measureRoot(ctx, input, requested);
    rows.push(...measured.rows);
    grand += measured.total;
  }
  if (input.total === true) rows.push({ path: "total", bytes: grand });
  const text: string = rows.map((row: Row): string => `${formatSize(row.bytes, input.human === true)}\t${row.path}`).join("\n");
  return textResult(text.length > 0 ? `${text}\n` : "", { total: grand });
});

interface Row { path: string; bytes: number; }

interface Measured { readonly rows: Row[]; readonly total: number; }

interface WalkUsage { readonly local: Row[]; readonly total: number; }

/**
 * Measures one requested path and keeps the rows the options ask for.
 *
 * @param ctx - Run context.
 * @param input - Validated tool input.
 * @param requested - Path as requested by the caller.
 * @returns The rows and the measured total.
 */
const measureRoot = async (ctx: RunContext, input: Input, requested: string): Promise<Measured> => {
  const target: CheckedPath = await checkPath(ctx, requested, false);
  const rootStats: Stats | BigIntStats = await rootStatsFor(ctx, input.follow === true, target.full, requested);
  const seen: Set<string> = new Set<string>();
  let total: number = usage(rootStats, seen);
  const local: Row[] = [];
  if (input.all === true && !rootStats.isDirectory()) local.push({ path: requested, bytes: total });
  if (rootStats.isDirectory()) {
    const walked: WalkUsage = await walkUsage(ctx, input, target.full, num(rootStats.dev), seen);
    total += walked.total;
    local.push(...walked.local);
  }
  return {
    rows: rootRows(input, requested, rootStats, local, total),
    total,
  };
};

/**
 * Stats a measurement root, following its final symlink when asked.
 *
 * @param ctx - Run context.
 * @param follow - Whether to follow the final symlink.
 * @param full - Resolved absolute path.
 * @param requested - Path as requested by the caller.
 * @returns The root statistics.
 */
const rootStatsFor = async (ctx: RunContext, follow: boolean, full: string, requested: string): Promise<Stats | BigIntStats> => follow
  ? await ctx.sandbox.stat(full, requested)
  : await ctx.sandbox.lstat(full, requested);

/**
 * Computes the allocated size of one entry, counting a hard link once.
 *
 * @param stats - Entry statistics.
 * @param seen - Hard-link identities already counted.
 * @returns The allocated bytes, or zero for an already counted link.
 */
const usage = (stats: Awaited<ReturnType<typeof fs.lstat>>, seen: Set<string>): number => {
  if (!stats.isDirectory() && num(stats.nlink) > 1) {
    const key: string = `${String(num(stats.dev))}:${String(num(stats.ino))}`;
    if (seen.has(key)) return 0;
    seen.add(key);
  }
  return num(stats.blocks) * 512;
};

/**
 * Walks one directory tree and accumulates entry usage.
 *
 * @param ctx - Run context.
 * @param input - Validated tool input.
 * @param root - Resolved absolute root.
 * @param rootDev - Device id of the measurement root.
 * @param seen - Hard-link identities already counted.
 * @returns The local rows and the measured total.
 */
const walkUsage = async (ctx: RunContext, input: Input, root: string, rootDev: number, seen: Set<string>): Promise<WalkUsage> => {
  const { signal, concurrency } = ctx;
  const walkEntries: WalkEntry[] = await walkAll(root, {
    followSymlinks: input.follow === true,
    recursive: true,
    includeHidden: true,
    ...(input.maxDepth === undefined ? {} : { maxDepth: input.maxDepth }),
    signal,
    concurrency,
  });
  const local: Row[] = [];
  let total: number = 0;
  for (const entry of walkEntries) {
    if (input.oneFileSystem === true && num(entry.stats.dev) !== rootDev) continue;
    const bytes: number = usage(entry.stats, seen);
    total += bytes;
    if (input.all === true || entry.stats.isDirectory()) local.push({ path: entry.path, bytes });
  }
  return { local, total };
};

/**
 * Chooses the rows reported for one measurement root.
 *
 * @param input - Validated tool input.
 * @param requested - Path as requested by the caller.
 * @param rootStats - Root statistics.
 * @param local - Rows collected while walking.
 * @param total - Total bytes for the root.
 * @returns The rows for this root.
 */
const rootRows = (input: Input, requested: string, rootStats: Stats | BigIntStats, local: Row[], total: number): Row[] => {
  if (!rootStats.isDirectory()) return [{ path: requested, bytes: total }];
  if (input.summarize === true) return [{ path: requested, bytes: total }];
  return [...local, { path: requested, bytes: total }];
};
