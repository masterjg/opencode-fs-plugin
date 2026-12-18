import { outputBoundary, resolveOutputTarget } from "../core/safe-output.js";
import type { DeepReadonly } from "../core/readonly.js";
import { eachSequential } from "../core/sequential.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { RunContext } from "../core/types.js";

/**
 * Collects the paths whose mutation reported a change.
 *
 * @param paths - Requested paths.
 * @param change - Per-path mutation.
 * @returns Changed paths in request order.
 */
export const changedPaths = async function changedPaths(
  paths: readonly string[],
  change: (requested: string) => Promise<boolean>,
): Promise<string[]> {
  const changed: string[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    if (await change(requested)) {changed.push(requested);}
  });
  return changed;
};
/**
 * Resolves a followed path and gates its permission boundary.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param directoryBoundary - True for a containing-directory boundary.
 * @returns The canonical path.
 */
export const resolveFollowedPath = async function resolveFollowedPath(ctx: DeepReadonly<RunContext>, requested: string, directoryBoundary: boolean): Promise<string> {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  await ctx.permission.assert([{
    boundary: directoryBoundary ? outputBoundary(target.full) : target.full,
    target,
  }]);
  return target.full;
};
/**
 * Resolves an output path and gates its containing-directory boundary.
 *
 * @param ctx - Run context.
 * @param requested - Requested output path.
 * @returns The canonical path.
 */
export const resolveOutputPath = async function resolveOutputPath(ctx: DeepReadonly<RunContext>, requested: string): Promise<string> {
  const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, requested);
  await ctx.permission.assert([{ boundary: outputBoundary(target.full), target }]);
  return target.full;
};
