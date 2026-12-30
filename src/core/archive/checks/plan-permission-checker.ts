import * as path from 'node:path';
import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import type { Plan as ArchivePlan } from '@/core/archive/extraction/plan.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Ro } from '@/core/readonly/ro.js';

const DIRECTORY: ArchiveEntryKind = 'directory';

/**
 * Asserts archive plans with directory boundaries for directories and parents otherwise.
 */
export class PlanPermissionChecker {
  private readonly directoryKind: ArchiveEntryKind = DIRECTORY;

  /**
   * Checks the configured value.
   *
   * @param gate The gate input.
   * @param plans The plans input.
   * @param root The root input.
   */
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
