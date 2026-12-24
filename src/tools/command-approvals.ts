import * as path from 'node:path';
import type { ApprovedPath, NetworkApprovals } from './command-types.js';
import type { BigIntStats, Stats } from 'node:fs';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
const existingBoundary = async function existingBoundary(
  ctx: Ctx,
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
    mk(path.dirname(current), /m1fv/u),
  );
};
type ApprovalContext = Exclude<Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>, never>;
export const approveDeniedPaths = async (
  ctx: ApprovalContext,
  network: Exclude<Extract<Exclude<Extract<Ro<NetworkApprovals>, unknown>, never>, unknown>, never>,
  deniedPaths: Ro<string[]>,
): Promise<ApprovedPath[]> => {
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
    if (network.approved.some((entry: Ro<ApprovedPath>): boolean => entry.full === dirTarget.full)) {
      return;
    }
    await ctx.permission.assertExternal([{ boundary: dirTarget.full, target: dirTarget }]);
    approved.push({ full: dirTarget.full });
  });
  return approved;
};
