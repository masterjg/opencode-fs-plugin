import type { Cage as CagedCage } from '@/tools/system/command/caged/cage.js';
import type { Plan as CagedPlan } from '@/tools/system/command/caged/plan.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Creates a procage cage from a caged command plan.
 */
export interface Factory {
  readonly create: (plan: Ro<CagedPlan>) => Promise<CagedCage>;
}
