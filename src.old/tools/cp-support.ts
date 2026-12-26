import { outputBoundary, resolveOutputTarget } from '../core/safe-output.js';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import type { ResolvedTarget } from '../core/sandbox.js';

export const changedPaths = async (
  paths: readonly string[],
  change: (requested: string) => Promise<boolean>,
): Promise<string[]> => {
  const changed: string[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    if (await change(requested)) {
      changed.push(requested);
    }
  });
  return changed;
};
export const resolveFollowedPath = async (ctx: Ctx, requested: string, directoryBoundary: boolean): Promise<string> => {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  await ctx.permission.assert([
    { boundary: directoryBoundary ? outputBoundary(target.full) : target.full, target },
  ]);
  return target.full;
};
export const resolveOutputPath = async (ctx: Ctx, requested: string): Promise<string> => {
  const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, requested);
  await ctx.permission.assert([{ boundary: outputBoundary(target.full), target }]);
  return target.full;
};
