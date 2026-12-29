import type { Cage as CagedCage } from '../caged/cage.js';
import type { Plan as CagedPlan } from '../caged/plan.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Creates a procage cage from a caged command plan. */
export interface Factory {
  readonly create: (plan: Ro<CagedPlan>) => Promise<CagedCage>;
}
