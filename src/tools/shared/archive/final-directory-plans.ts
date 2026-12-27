import * as path from 'node:path';
import type { ArchiveEntryKind } from './archive-entry-kind.js';
import type { ArchivePlan } from './archive-plan.js';
import type { DirectoryPlanSelecting } from './final-directory-plan-selecting.js';

const DIRECTORY: ArchiveEntryKind = 'directory';

/** Selects the last plan per directory target and sorts deepest-first. */
export class DeepestDirectoryPlanSelector implements DirectoryPlanSelecting {
  private readonly directoryKind: ArchiveEntryKind = DIRECTORY;

  public select<T extends ArchivePlan>(plans: readonly T[]): T[] {
    const last: Map<string, T> = new Map<string, T>();
    for (const plan of plans) {
      if (plan.kind === this.directoryKind) {
        last.set(plan.target.full, plan);
      }
    }
    return [...last.values()].sort(
      (left: T, right: T): number => right.target.full.split(path.sep).length
        - left.target.full.split(path.sep).length,
    );
  }
}
