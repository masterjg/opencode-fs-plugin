import type { ArchivePlan } from './archive-plan.js';

/** Selects final directory plans ordered deepest-first. */
export interface DirectoryPlanSelecting {
  readonly select: <T extends ArchivePlan>(plans: readonly T[]) => T[];
}
