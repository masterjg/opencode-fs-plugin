import type { BigIntStats, Stats } from 'node:fs';
import { type CheckedPath, checkPath } from './mountpoint.js';
import {
  rootStatsFor,
  type Row,
  usage,
  type WalkUsage,
  walkUsage,
} from './du-walk.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { Input } from './du-schema.js';
import { num } from '../core/fsutil.js';
import type { RunContext } from '../core/types.js';

export interface Measured {
  readonly rows: Row[];
  readonly total: number;
}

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

/**
 * Resolves a measurement target and its root stats.
 *
 * @param ctx - Run context.
 * @param input - Validated tool input.
 * @param requested - Path as requested by the caller.
 * @returns The checked target and root stats.
 */
const resolveRoot = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  requested: string,
): Promise<{ rootStats: Stats | BigIntStats; target: CheckedPath }> => {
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
  return { rootStats, target };
};

/**
 * Measures one directory tree.
 *
 * @param ctx - Run context.
 * @param input - Validated tool input.
 * @param target - Checked measurement target.
 * @param rootStats - Root statistics.
 * @param requested - Path as requested by the caller.
 * @returns Local rows and total bytes.
 */
const measureTree = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  target: DeepReadonly<CheckedPath>,
  rootStats: DeepReadonly<Stats | BigIntStats>,
  requested: string,
): Promise<WalkUsage> => {
  const seen: Set<string> = new Set<string>();
  const rootTotal: number = usage(rootStats, seen);
  const local: Row[] = [];
  if ((input.all ?? false) && !rootStats.isDirectory()) {
    local.push({ bytes: rootTotal, path: requested });
  }
  if (!rootStats.isDirectory()) {
    return { local, total: rootTotal };
  }
  const walked: WalkUsage = await walkUsage(
    ctx,
    input,
    target.full,
    num(rootStats.dev),
    seen,
  );
  return { local: [...local, ...walked.local], total: rootTotal + walked.total };
};

/**
 * Measures one requested path and keeps the rows the options ask for.
 *
 * @param ctx - Run context.
 * @param input - Validated tool input.
 * @param requested - Path as requested by the caller.
 * @returns The rows and the measured total.
 */
export const measureRoot = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  requested: string,
): Promise<Measured> => {
  const { rootStats, target }: { rootStats: Stats | BigIntStats; target: CheckedPath } = await resolveRoot(
    ctx,
    input,
    requested,
  );
  const measured: WalkUsage = await measureTree(
    ctx,
    input,
    target,
    rootStats,
    requested,
  );
  return {
    rows: rootRows(
      input,
      requested,
      rootStats,
      measured.local,
      measured.total,
    ),
    total: measured.total,
  };
};
