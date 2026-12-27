import type { CagedPlan } from './caged-plan.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the explicit child environment for one caged run. */
export interface ChildEnvProvider {
  readonly build: (plan: Ro<CagedPlan>) => Record<string, string>;
}
