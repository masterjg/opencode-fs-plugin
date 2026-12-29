import type { CagedCage } from '../caged/cage.js';
import type { CagedPlan } from '../caged/plan.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Creates a procage cage from a caged command plan. */
export interface CageFactory {
  readonly create: (plan: Ro<CagedPlan>) => Promise<CagedCage>;
}
