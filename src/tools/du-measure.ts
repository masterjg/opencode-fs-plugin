import type { BigIntStats, Stats } from 'node:fs';
import { type CheckedPath, checkPath } from './mountpoint.js';
import {
  rootStatsFor,
  type Row,
  usage,
  type WalkUsage,
  walkUsage,
} from './du-walk.js';
import type { Ctx } from '../core/types.js';
import type { Input } from './du-schema.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';
export interface Measured {
  readonly rows: Row[];
  readonly total: number;
}
const rootRows = (
  input: Ro<Input>,
  requested: string,
  rootStats: Ro<Stats | BigIntStats>,
  local: Ro<Row[]>,
  total: number,
): Row[] => {
  if (!rootStats.isDirectory()) {
    return [{ bytes: total, path: requested }];
  }
  if (input.summarize ?? false) {
    return [{ bytes: total, path: requested }];
  }
  return mk([...local, { bytes: total, path: requested }], /m1g3/u);
};
const resolveRoot = async function resolveRoot(
  ctx: Extract<Ctx, unknown>,
  input: Exclude<Extract<Exclude<Extract<Ro<Input>, unknown>, never>, unknown>, never>,
  requested: Extract<Exclude<Extract<string, unknown>, never>, unknown>,
): Promise<{ rootStats: Stats | BigIntStats; target: CheckedPath }> {
  const target: CheckedPath = await checkPath(
    ctx,
    mk(requested, /mx1/u),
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
const measureTree = async (
  ctx: Readonly<Readonly<Ctx>>,
  input: Ro<Input>,
  target: Ro<CheckedPath>,
  rootStats: Ro<Stats | BigIntStats>,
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
export const measureRoot = async (ctx: Ctx, input: Ro<Input>, requested: string): Promise<Measured> => {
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
