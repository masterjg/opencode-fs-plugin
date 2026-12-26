import { absoluteFor } from './absolute-for.js';
import { readStats } from './read-stats.js';
import type { ResolvedTarget } from './resolved-target.js';
import { resolvedTargetOf } from './resolved-target-of.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';

/** Resolves an existing target after following all symbolic links. */
export const resolveFollowTarget = async (context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> => {
  const abs: string = absoluteFor(context, target);
  const real: string = await readStats(
    context.errors,
    async (pathTarget: string): Promise<string> => await context.runtime.fs.realpath(pathTarget),
    abs,
    target,
  );
  return resolvedTargetOf(
    context,
    real,
    target,
    real,
  );
};
