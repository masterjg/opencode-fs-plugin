import type { ArchivePlan } from './archive-plan.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { PermissionGate } from '@/core/permissions/permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Asserts one bulk archive permission set for planned entries and root. */
export interface ArchivePlanChecking {
  readonly check: (
    gate: Ro<PermissionGate>,
    plans: readonly ArchivePlan[],
    root: PermissionEntry,
  ) => Promise<void>;
}
