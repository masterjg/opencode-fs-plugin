import type { BigIntStats, Stats } from 'node:fs';
import { createFileTarget, sandboxLstatOptional } from '../core/fsutil.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
} from '../core/types.js';
import { changedPaths } from './cp-support.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
export * from './cp-paths-exports-0.js';
export * from './cp-paths-exports-1.js';
const resolvePreparedTarget = async (ctx: Ctx, requested: string, noDereference: boolean): Promise<ResolvedTarget> => {
  if (noDereference) {
    return await ctx.sandbox.resolveForCreate(requested);
  }
  return await ctx.sandbox.resolveForWrite(requested);
};
const preparedBoundary = (ctx: Ctx, target: Ro<ResolvedTarget>, stats: Ro<Stats | BigIntStats | undefined>): string => {
  const kind: 'directory' | 'file' = stats?.isDirectory() ?? false ? 'directory' : 'file';
  return ctx.sandbox.boundaryFor(target.full, kind);
};
const createPreparedTarget = async (
  ctx: Ctx,
  target: Ro<ResolvedTarget>,
  requested: string,
  noCreate: boolean,
): Promise<Stats | BigIntStats | undefined> => {
  if (noCreate) {
    return NO_VALUE;
  }
  return await createFileTarget(
    ctx,
    target.full,
    mk(requested, /m1g1/u),
  );
};
type PreparedContext = Exclude<Extract<Ctx, unknown>, never>;
const prepareTargetStats = async (
  ctx: PreparedContext,
  target: Extract<Ro<ResolvedTarget>, unknown>,
  requested: string,
  noCreate: Extract<Exclude<Extract<boolean, unknown>, never>, unknown>,
): Promise<Stats | BigIntStats | undefined> => {
  let stats: Stats | BigIntStats | undefined = await sandboxLstatOptional(
    ctx,
    target.full,
    requested,
  );
  await ctx.permission.assert([{ boundary: preparedBoundary(
    ctx,
    target,
    stats,
  ), target }]);
  if (typeof stats === 'undefined') {
    stats = await createPreparedTarget(
      ctx,
      target,
      requested,
      noCreate,
    );
  }
  return mk(stats, /m185/u);
};
type PreparedTargetContext = Exclude<Extract<Ctx, unknown>, never>;
const withPreparedTarget = async function withPreparedTarget(
  ctx: PreparedTargetContext,
  requested: Exclude<Extract<Exclude<Extract<string, unknown>, never>, unknown>, never>,
  options: { readonly noCreate?: boolean; readonly noDereference?: boolean },
  run: (
    resolvedTarget: Ro<ResolvedTarget>,
    resolvedStats: Ro<Stats | BigIntStats>,
  ) => Promise<void>,
): Promise<boolean> {
  const target: ResolvedTarget = await resolvePreparedTarget(
    ctx,
    requested,
    options.noDereference ?? false,
  );
  const stats: Stats | BigIntStats | undefined = await prepareTargetStats(
    ctx,
    target,
    requested,
    options.noCreate ?? false,
  );
  if (typeof stats === 'undefined') {
    return false;
  }
  await run(target, stats);
  return true;
};
export const runPreparedChanges = async (
  ctx: Ctx,
  input: Ro<{
    readonly noCreate?: boolean;
    readonly noDereference?: boolean;
    readonly paths: readonly string[];
  }>,
  apply: (target: Ro<ResolvedTarget>, stats: Ro<Stats | BigIntStats>) => Promise<void>,
): ToolPromise => {
  const changed: string[] = await changedPaths(
    input.paths,
    async (requested: string): Promise<boolean> => await withPreparedTarget(
      ctx,
      requested,
      input,
      apply,
    ),
  );
  return textResult('', { changed });
};
