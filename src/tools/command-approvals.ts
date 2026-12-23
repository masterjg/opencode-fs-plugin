import * as path from 'node:path';
import type { ApprovedPath, NetworkApprovals } from './command-types.js';
import type { BigIntStats, Stats } from 'node:fs';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

/** @param ctx - @param candidate - @param current - @returns */
const existingBoundary = async function existingBoundary(
  ctx: DeepReadonly<RunContext>,
  candidate: string,
  current: string = candidate,
): Promise<ResolvedTarget | undefined> {
  const target: ResolvedTarget | undefined = await ctx.sandbox
    .resolveExisting(current, { allowRoot: true })
    .catch((): undefined => NO_VALUE);
  if (typeof target !== 'undefined') {
    return target.full === path.parse(target.full).root ? NO_VALUE : target;
  }
  return await existingBoundary(
    ctx,
    candidate,
    path.dirname(current),
  );
};

/**
 * Approves existing boundaries for denied paths.
 *
 * @param ctx - Run context.
 * @param network - Network approvals.
 * @param deniedPaths - Denied paths to approve.
 * @returns Newly approved paths.
 */
export const approveDeniedPaths = async function approveDeniedPaths(
  ctx: DeepReadonly<RunContext>,
  network: DeepReadonly<NetworkApprovals>,
  deniedPaths: DeepReadonly<string[]>,
): Promise<ApprovedPath[]> {
  const approved: ApprovedPath[] = [];
  await eachSequential(deniedPaths, async (candidate): Promise<void> => {
    const target: ResolvedTarget | undefined = await existingBoundary(ctx, candidate);
    if (typeof target === 'undefined') {
      return;
    }
    const stats: Stats | BigIntStats | undefined = await ctx.sandbox
      .stat(target.full, candidate)
      .catch((): undefined => NO_VALUE);
    if (typeof stats === 'undefined') {
      return;
    }
    const boundary: string = stats.isDirectory() ? target.full : path.dirname(target.full);
    const dirTarget: ResolvedTarget = await ctx.sandbox.resolveExisting(boundary, { allowRoot: true });
    if (network.approved.some((entry: DeepReadonly<ApprovedPath>): boolean => entry.full === dirTarget.full)) {
      return;
    }
    await ctx.permission.assertExternal([{ boundary: dirTarget.full, target: dirTarget }]);
    approved.push({ full: dirTarget.full });
  });
  return approved;
};
