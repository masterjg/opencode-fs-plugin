import {
  type CopyJob,
  destinationDirectory,
  type DestinationPlan,
  joinDestination,
  type Source,
} from './cp-paths.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { Input } from './cp-schema.js';
import { mapLimit } from '../core/parallel.js';
import { ONE } from '../core/numbers.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

const destinationCandidate = (plan: DeepReadonly<DestinationPlan>, source: DeepReadonly<Source>): string => {
  if (plan.directory || plan.multiple) {
    return joinDestination(plan.full, source.requested);
  }
  return plan.noClobber || source.isSymlink ? plan.unfollowed : plan.full;
};

const planJob = async (
  ctx: DeepReadonly<RunContext>,
  plan: DeepReadonly<DestinationPlan>,
  source: DeepReadonly<Source>,
): Promise<CopyJob> => {
  const unfollowed: boolean = plan.noClobber || source.isSymlink;
  const destination: ResolvedTarget = unfollowed
    ? await ctx.sandbox.resolveForCreate(destinationCandidate(plan, source))
    : await ctx.sandbox.resolveForWrite(destinationCandidate(plan, source));
  return { destination, source };
};

/**
 * Plans copy destinations for every source.
 *
 * @param ctx - Run context.
 * @param input - Parsed cp input.
 * @param sources - Resolved sources.
 * @returns Planned copy jobs.
 */
export const planCopies = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  sources: DeepReadonly<readonly Source[]>,
): Promise<CopyJob[]> => {
  const unfollowedTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
  const destinationTarget: ResolvedTarget = await ctx.sandbox.resolveForWrite(input.destination);
  const directory: boolean = await destinationDirectory(destinationTarget.full, sources.length);
  const plan: DestinationPlan = {
    directory,
    full: destinationTarget.full,
    multiple: sources.length > ONE,
    noClobber: input.noClobber ?? false,
    unfollowed: unfollowedTarget.full,
  };
  return await mapLimit(
    sources,
    ctx.concurrency,
    async (source: DeepReadonly<Source>): Promise<CopyJob> => await planJob(
      ctx,
      plan,
      source,
    ),
    ctx.signal,
  );
};
