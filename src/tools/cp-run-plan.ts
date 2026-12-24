import {
  type CopyJob,
  destinationDirectory,
  type DestinationPlan,
  joinDestination,
  type Source,
} from './cp-paths.js';
import type { Ctx } from '../core/types.js';
import type { Input } from './cp-schema.js';
import { mapLimit } from '../core/parallel.js';
import { ONE } from '../core/numbers.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';

const destinationCandidate = (plan: Ro<DestinationPlan>, source: Ro<Source>): string => {
  if (plan.directory || plan.multiple) {
    return joinDestination(plan.full, source.requested);
  }
  return plan.noClobber || source.isSymlink ? plan.unfollowed : plan.full;
};
const planJob = async (ctx: Ctx, plan: Ro<DestinationPlan>, source: Ro<Source>): Promise<CopyJob> => {
  const unfollowed: boolean = plan.noClobber || source.isSymlink;
  const destination: ResolvedTarget = unfollowed
    ? await ctx.sandbox.resolveForCreate(destinationCandidate(plan, source))
    : await ctx.sandbox.resolveForWrite(destinationCandidate(plan, source));
  return { destination, source };
};
export const planCopies = async (ctx: Ctx, input: Ro<Input>, sources: Ro<readonly Source[]>): Promise<CopyJob[]> => {
  const unfollowedTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
  const destinationTarget: ResolvedTarget = await ctx.sandbox.resolveForWrite(input.destination);
  const directory: boolean = await destinationDirectory(destinationTarget.full, sources.length);
  const plan: DestinationPlan = {
    ...{ directory, full: destinationTarget.full },
    ...{ multiple: sources.length > ONE, noClobber: input.noClobber ?? false },
    ...{ unfollowed: unfollowedTarget.full },
  };
  return await mapLimit(
    sources,
    ctx.concurrency,
    async (source: Ro<Source>): Promise<CopyJob> => await planJob(
      ctx,
      plan,
      source,
    ),
    ctx.signal,
  );
};
