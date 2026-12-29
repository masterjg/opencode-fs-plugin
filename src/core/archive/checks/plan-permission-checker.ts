import * as path from 'node:path';
import type { ArchiveEntryKind } from '../shared/entry-kind.js';
import type { ArchivePlan } from '../extraction/plan.js';

import type { PermissionEntry } from '@/core/permissions/entry.js';
import type { PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const DIRECTORY: ArchiveEntryKind = 'directory';

/** Asserts archive plans with directory boundaries for directories and parents otherwise. */
export class ArchivePlanPermissionChecker {
  private readonly directoryKind: ArchiveEntryKind = DIRECTORY;

  public async check(
    gate: Ro<PermissionGate>,
    plans: readonly ArchivePlan[],
    root: PermissionEntry,
  ): Promise<void> {
    const entries: PermissionEntry[] = plans.map(
      (plan: ArchivePlan): PermissionEntry => ({
        boundary: plan.kind === this.directoryKind
          ? plan.target.full
          : path.dirname(plan.target.full),
        target: plan.target,
      }),
    );
    entries.push(root);
    await gate.assert(entries);
  }
}
