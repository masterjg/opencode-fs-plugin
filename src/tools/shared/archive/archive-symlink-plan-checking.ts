import type { ArchivePlan } from './archive-plan.js';

/** Rejects extraction plans with symlink collisions or descendants. */
export interface ArchiveSymlinkPlanChecking {
  readonly check: (plans: readonly ArchivePlan[]) => void;
}
