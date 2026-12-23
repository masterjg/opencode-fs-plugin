import type { BigIntStats, Stats } from 'node:fs';
import { createFileTarget, sandboxLstatOptional } from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

export {
  type CopyFlags,
  type CopyJob,
  type CopySettings,
  copySettings,
  destinationDirectory,
  type DestinationPlan,
  joinDestination,
  type Limiter,
  type PermissionEntry,
  type Referent,
  type ResolvedSource,
  resolveSource,
  sameInode,
  type Source,
} from './cp-paths-ops.js';

const resolvePreparedTarget = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  noDereference: boolean,
): Promise<ResolvedTarget> => {
  if (noDereference) {
    return await ctx.sandbox.resolveForCreate(requested);
  }
  return await ctx.sandbox.resolveForWrite(requested);
};

const preparedBoundary = (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
  stats: DeepReadonly<Stats | BigIntStats | undefined>,
): string => {
  const kind: 'directory' | 'file' = stats?.isDirectory() ?? false ? 'directory' : 'file';
  return ctx.sandbox.boundaryFor(target.full, kind);
};

const createPreparedTarget = async (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
  requested: string,
  noCreate: boolean,
): Promise<Stats | BigIntStats | undefined> => {
  if (noCreate) {
    return NO_VALUE;
  }
  return await createFileTarget(
    ctx,
    target.full,
    requested,
  );
};

/**
 * Checks target permissions and creates the target when requested.
 *
 * @param ctx - Run context.
 * @param target - Resolved target.
 * @param requested - Requested path.
 * @param noCreate - Whether creating is disabled.
 * @returns Target stats, or undefined when no target exists.
 */
const prepareTargetStats = async (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
  requested: string,
  noCreate: boolean,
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
  return stats;
};

/**
 * Runs a mutation for one target, creating it when requested.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param options - No-follow and no-create switches.
 * @param run - Mutation applied to the prepared target.
 * @returns True when the target existed or was created.
 */
export const withPreparedTarget = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  options: { readonly noCreate?: boolean; readonly noDereference?: boolean },
  run: (
    resolvedTarget: DeepReadonly<ResolvedTarget>,
    resolvedStats: DeepReadonly<Stats | BigIntStats>,
  ) => Promise<void>,
): Promise<boolean> => {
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
