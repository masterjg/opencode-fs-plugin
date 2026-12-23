import type { DeepReadonly } from './readonly.js';
import { mapLimit } from './parallel.js';
import type { ResolvedTarget } from './sandbox.js';
import type { RunContext } from './types.js';
import { ZERO } from './numbers.js';

/** One requested input path with its resolved sandbox target. */
export interface InputTarget {
  readonly full: string;
  readonly requested: string;
  readonly target: ResolvedTarget;
}

/**
 * Maps a resolved input to its permission entry.
 *
 * @param input - Resolved input target.
 * @returns Permission entry for the full input path.
 */
const permissionEntry = function permissionEntry({ target }: DeepReadonly<InputTarget>): {
  boundary: string;
  target: ResolvedTarget;
} {
  return { boundary: target.full, target };
};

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
export const resolveReadTargets = async function resolveReadTargets(
  ctx: DeepReadonly<RunContext>,
  paths: readonly string[],
): Promise<InputTarget[]> {
  const targets: InputTarget[] = await mapLimit(
    paths,
    ctx.concurrency,
    async (requested: string): Promise<InputTarget> => {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      const full: string = target.full;
      return {
        full,
        requested,
        target,
      };
    },
    ctx.signal,
  );
  if (targets.length > ZERO) {
    await ctx.permission.assert(targets.map(permissionEntry));
  }
  return targets;
};
