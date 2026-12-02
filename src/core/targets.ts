import type { ResolvedTarget } from "./sandbox.js";
import { mapLimit } from "./parallel.js";
import type { RunContext } from "./types.js";

/**
 * One requested input path with its resolved sandbox target.
 */
export interface InputTarget {
  readonly requested: string;
  readonly full: string;
  readonly target: ResolvedTarget;
}

/**
 * Maps a resolved input to its permission entry.
 *
 * @param input - Resolved input target.
 * @returns Permission entry for the full input path.
 */
function permissionEntry({ target }: InputTarget): { target: ResolvedTarget; boundary: string } {
  return { target, boundary: target.full };
}

/**
 * Resolves every requested input path and asserts read access for all of them.
 *
 * Resolution runs in bounded parallel and preserves request order so tools can
 * report paths in the same order the caller supplied them.
 *
 * @param ctx - Run context.
 * @param paths - Requested paths.
 * @returns Resolved targets.
 */
export async function resolveReadTargets(ctx: RunContext, paths: readonly string[]): Promise<InputTarget[]> {
  const targets: InputTarget[] = await mapLimit(
    paths,
    ctx.concurrency,
    async (requested: string) : Promise<InputTarget> => {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      const full: string = target.full;
      return { requested, full, target };
    },
    ctx.signal,
  );
  if (targets.length > 0) await ctx.permission.assert(targets.map(permissionEntry));
  return targets;
}
