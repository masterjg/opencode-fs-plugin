import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import type * as fs from "node:fs/promises";
import type { BigIntStats, Stats } from "node:fs";
import { num, walkAll } from "../core/fsutil.js";
import { humanSize } from "../core/format.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; summarize: TOptional<TBoolean>; all: TOptional<TBoolean>; human: TOptional<TBoolean>; total: TOptional<TBoolean>; maxDepth: TOptional<TInteger>; follow: TOptional<TBoolean>; oneFileSystem: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Paths to measure. Default: ['.']." })),
    summarize: Type.Optional(Type.Boolean({ description: "Only print a total per argument (`-s`)." })),
    all: Type.Optional(Type.Boolean({ description: "Print every file, not just directories (`-a`)." })),
    human: Type.Optional(Type.Boolean({ description: "Human-readable sizes (`-h`)." })),
    total: Type.Optional(Type.Boolean({ description: "Print a grand total (`-c`)." })),
    maxDepth: Type.Optional(Type.Integer({ minimum: 0, description: "Maximum recursion depth (`-d`)." })),
    follow: Type.Optional(Type.Boolean({ description: "Follow symlinks (`-L`)." })),
    oneFileSystem: Type.Optional(Type.Boolean({ description: "Stay on the starting filesystem (`-x`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Row {
  path: string;
  bytes: number;
}

interface Measured {
  rows: Row[];
  total: number;
}

interface WalkUsage {
  local: Row[];
  total: number;
}

export const duTool: ToolSpec<Input> = {
  name: "du",
  description:
    "Estimate file and directory space usage with Linux `du` semantics (`-s`, `-a`, `-h`, `-c`, " +
    "`-d`, `-L`, `-x`). Hard links are counted once.",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; follow?: boolean; human?: boolean; all?: boolean; summarize?: boolean; total?: boolean; maxDepth?: number; oneFileSystem?: boolean; }) : Promise<ToolResult> {
    const paths: string[] = input.paths ?? ["."];
    const rows: Row[] = [];
    let grand: number = 0;
    for (const requested of paths) {
      const measured: Measured = await measureRoot(
        ctx,
        input,
        requested,
      );
      rows.push(...measured.rows);
      grand += measured.total;
    }
    if (input.total === true) rows.push({ path: "total", bytes: grand });
    const text: string = rows
      .map((row: Row) : string => `${input.human === true ? humanSize(row.bytes) : String(Math.ceil(row.bytes / 1024))}\t${row.path}`)
      .join("\n");
    return textResult(text.length > 0 ? `${text}\n` : "", { total: grand });
  },
};

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {string} requested
 * @returns {Promise<Measured>}
 */
async function measureRoot(ctx: RunContext, input: Input, requested: string): Promise<Measured> {
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  await ctx.permission.assert([{ target, boundary: target.full }]);
  const rootStats: Stats | BigIntStats = await rootStatsFor(
    ctx,
    input.follow === true,
    target.full,
    requested,
  );
  const seen: Set<string> = new Set<string>();
  let total: number = usage(rootStats, seen);
  const local: Row[] = [];
  if (input.all === true && !rootStats.isDirectory()) {
    local.push({ path: requested, bytes: total });
  }
  if (rootStats.isDirectory()) {
    const walked: WalkUsage = await walkUsage(
      ctx,
      input,
      target.full,
      num(rootStats.dev),
      seen,
    );
    total += walked.total;
    local.push(...walked.local);
  }
  return {
    rows: rootRows(
      input,
      requested,
      rootStats,
      local,
      total,
    ),
    total,
  };
}

/**
 * @param {RunContext} ctx
 * @param {boolean} follow
 * @param {string} full
 * @param {string} requested
 * @returns {Promise<Stats | BigIntStats>}
 */
async function rootStatsFor(
  ctx: RunContext,
  follow: boolean,
  full: string,
  requested: string,
): Promise<Stats | BigIntStats> {
  return follow
    ? await ctx.sandbox.stat(full, requested)
    : await ctx.sandbox.lstat(full, requested);
}

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {string} root
 * @param {number} rootDev
 * @param {Set<string>} seen
 * @returns {Promise<WalkUsage>}
 */
async function walkUsage(
  ctx: RunContext,
  input: Input,
  root: string,
  rootDev: number,
  seen: Set<string>,
): Promise<WalkUsage> {
  const walkEntries: WalkEntry[] = await walkAll(root, {
    recursive: true,
    followSymlinks: input.follow === true,
    ...(input.maxDepth === undefined ? {} : { maxDepth: input.maxDepth }),
    includeHidden: true,
    signal: ctx.signal,
    concurrency: ctx.concurrency,
  });
  const local: Row[] = [];
  let total: number = 0;
  for (const entry of walkEntries) {
    if (input.oneFileSystem === true && num(entry.stats.dev) !== rootDev) continue;
    const bytes: number = usage(entry.stats, seen);
    total += bytes;
    if (input.all === true || entry.stats.isDirectory()) {
      local.push({ path: entry.path, bytes });
    }
  }
  return { local, total };
}

/**
 * @param {Input} input
 * @param {string} requested
 * @param {BigIntStats | Stats} rootStats
 * @param {Row[]} local
 * @param {number} total
 * @returns {Row[]}
 */
function rootRows(
  input: Input,
  requested: string,
  rootStats: Stats | BigIntStats,
  local: Row[],
  total: number,
): Row[] {
  if (!rootStats.isDirectory()) return [{ path: requested, bytes: total }];
  if (input.summarize === true) return [{ path: requested, bytes: total }];
  return [...local, { path: requested, bytes: total }];
}

/**
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats
 * @param {Set<string>} seen
 * @returns {number}
 */
function usage(stats: Awaited<ReturnType<typeof fs.lstat>>, seen: Set<string>): number {
  if (!stats.isDirectory() && num(stats.nlink) > 1) {
    const key: string = `${String(num(stats.dev))}:${String(num(stats.ino))}`;
    if (seen.has(key)) return 0;
    seen.add(key);
  }
  return num(stats.blocks) * 512;
}
