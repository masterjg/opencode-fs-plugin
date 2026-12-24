import type { Ctx } from './types.js';
import { mapLimit } from './parallel.js';
import type { ResolvedTarget } from './sandbox.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';

export type InputTarget = { readonly full: string; readonly requested: string }
  & { readonly target: ResolvedTarget };
const permissionEntry = function permissionEntry({ target }: Ro<InputTarget>): {
  boundary: string;
  target: ResolvedTarget;
} {
  return { boundary: target.full, target };
};
export const resolveReadTargets = async function resolveReadTargets(
  ctx: Ctx,
  paths: readonly string[],
): Promise<InputTarget[]> {
  const targets: InputTarget[] = await mapLimit(
    paths,
    ctx.concurrency,
    async (requested: string): Promise<InputTarget> => {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      const full: string = target.full;
      return { ...{ full, requested }, ...{ target } };
    },
    ctx.signal,
  );
  if (targets.length > ZERO) {
    await ctx.permission.assert(targets.map(permissionEntry));
  }
  return targets;
};
