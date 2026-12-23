import type * as fs from 'node:fs/promises';
import type { BigIntStats, Stats } from 'node:fs';
import { type CheckedPath, checkPath } from './mountpoint.js';
import {
  closedObject,
  flagField,
  readTool,
} from './cp.js';
import {
  num,
  walkAll,
  type WalkEntry,
} from '../core/fsutil.js';
import {
  NUMBER_512,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TInteger,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { formatSize } from './df.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  all: TOptional<TBoolean>;
  follow: TOptional<TBoolean>;
  human: TOptional<TBoolean>;
  maxDepth: TOptional<TInteger>;
  oneFileSystem: TOptional<TBoolean>;
  paths: TOptional<TArray<TString>>;
  summarize: TOptional<TBoolean>;
  total: TOptional<TBoolean>;
}> = closedObject({
  all: flagField('Print every file, not just directories (`-a`).'),
  follow: flagField('Follow symlinks (`-L`).'),
  human: flagField('Human-readable sizes (`-h`).'),
  maxDepth: typebox.optional(typebox.integer({ description: 'Maximum recursion depth (`-d`).', minimum: ZERO })),
  oneFileSystem: flagField('Stay on the starting filesystem (`-x`).'),
  paths: typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), { description: "Paths to measure. Default: ['.']." }),
  ),
  summarize: flagField('Only print a total per argument (`-s`).'),
  total: flagField('Print a grand total (`-c`).'),
});
interface Row {
  bytes: number;
  path: string;
}
interface Measured {
  readonly rows: Row[];
  readonly total: number;
}
interface WalkUsage {
  readonly local: Row[];
  readonly total: number;
}

/** Stats a measurement root, following its final symlink when asked. @param ctx - Run context. @param follow - Whether to follow the final symlink. @param full - Resolved absolute path. @param requested - Path as requested by the caller. @returns The root statistics. */
const rootStatsFor = async (
  ctx: DeepReadonly<RunContext>,
  follow: boolean,
  full: string,
  requested: string,
): Promise<Stats | BigIntStats> => {
  if (follow) {
    return await ctx.sandbox.stat(full, requested);
  }
  return await ctx.sandbox.lstat(full, requested);
};

/** Computes the allocated size of one entry, counting a hard link once. @param stats - Entry statistics. @param seen - Hard-link identities already counted. @returns The allocated bytes, or zero for an already counted link. */
const usage = (stats: DeepReadonly<Awaited<ReturnType<typeof fs.lstat>>>, seen: DeepReadonly<Set<string>>): number => {
  if (!stats.isDirectory() && num(stats.nlink) > ONE) {
    const key: string = `${String(num(stats.dev))}:${String(num(stats.ino))}`;
    if (seen.has(key)) {
      return ZERO;
    }
    seen.add(key);
  }
  return num(stats.blocks) * NUMBER_512;
};

/** Walks one directory tree and accumulates entry usage. @param ctx - Run context. @param input - Validated tool input. @param root - Resolved absolute root. @param rootDev - Device id of the measurement root. @param seen - Hard-link identities already counted. @returns The local rows and the measured total. */
const withinDevice = function withinDevice(
  input: DeepReadonly<Input>,
  entry: DeepReadonly<WalkEntry>,
  rootDev: number,
): boolean {
  return !(input.oneFileSystem ?? false) || num(entry.stats.dev) === rootDev;
};

const shouldReportRow = function shouldReportRow(input: DeepReadonly<Input>, entry: DeepReadonly<WalkEntry>): boolean {
  return (input.all ?? false) || entry.stats.isDirectory();
};

const walkUsage = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  root: string,
  rootDev: number,
  seen: DeepReadonly<Set<string>>,
): Promise<WalkUsage> => {
  const { signal, concurrency } = ctx;
  const walkEntries: WalkEntry[] = await walkAll(root, {
    followSymlinks: input.follow ?? false,
    includeHidden: true,
    recursive: true,
    ...typeof input.maxDepth === 'undefined' ? {} : { maxDepth: input.maxDepth },
    concurrency,
    signal,
  });
  const local: Row[] = [];
  let total: number = 0;
  for (const entry of walkEntries) {
    if (!withinDevice(
      input,
      entry,
      rootDev,
    )) {
      continue;
    }
    const bytes: number = usage(entry.stats, seen);
    total += bytes;
    if (shouldReportRow(input, entry)) {
      local.push({ bytes, path: entry.path });
    }
  }
  return { local, total };
};

/** Chooses the rows reported for one measurement root. @param input - Validated tool input. @param requested - Path as requested by the caller. @param rootStats - Root statistics. @param local - Rows collected while walking. @param total - Total bytes for the root. @returns The rows for this root. */
const rootRows = (
  input: DeepReadonly<Input>,
  requested: string,
  rootStats: DeepReadonly<Stats | BigIntStats>,
  local: DeepReadonly<Row[]>,
  total: number,
): Row[] => {
  if (!rootStats.isDirectory()) {
    return [{ bytes: total, path: requested }];
  }
  if (input.summarize ?? false) {
    return [{ bytes: total, path: requested }];
  }
  return [...local, { bytes: total, path: requested }];
};

/** Measures one requested path and keeps the rows the options ask for. @param ctx - Run context. @param input - Validated tool input. @param requested - Path as requested by the caller. @returns The rows and the measured total. */
const measureRoot = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  requested: string,
): Promise<Measured> => {
  const target: CheckedPath = await checkPath(
    ctx,
    requested,
    false,
  );
  const rootStats: Stats | BigIntStats = await rootStatsFor(
    ctx,
    input.follow ?? false,
    target.full,
    requested,
  );
  const seen: Set<string> = new Set<string>();
  let total: number = usage(rootStats, seen);
  const local: Row[] = [];
  if ((input.all ?? false) && !rootStats.isDirectory()) {
    local.push({ bytes: total, path: requested });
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
};
export const duTool: ToolSpec<Input> = readTool<Input>(
  'du',
  'Estimate file and directory space usage with Linux `du` semantics (`-s`, `-a`, `-h`, `-c`, `-d`, `-L`, `-x`). Hard links are counted once.',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const rows: Row[] = [];
    const paths: readonly string[] = input.paths ?? ['.'];
    let grand: number = 0;
    await eachSequential(paths, async (requested): Promise<void> => {
      const measured: Measured = await measureRoot(
        ctx,
        input,
        requested,
      );
      rows.push(...measured.rows);
      grand += measured.total;
    });
    if (input.total ?? false) {
      rows.push({ bytes: grand, path: 'total' });
    }
    const text: string = rows
      .map((row: DeepReadonly<Row>): string => `${formatSize(row.bytes, input.human ?? false)}\t${row.path}`)
      .join('\n');
    return textResult(text.length > ZERO ? `${text}\n` : '', { total: grand });
  },
);
