import * as path from 'node:path';
import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import type { Plan as ArchivePlan } from '@/core/archive/extraction/plan.js';

const DIRECTORY: ArchiveEntryKind = 'directory';

/**
 * Selects the last plan per directory target and sorts deepest-first.
 */
export class DeepestDirectoryPlanSelector {
  private readonly directoryKind: ArchiveEntryKind = DIRECTORY;

  /**
   * Selects the configured value.
   *
   * @param plans The plans input.
   * @returns The resulting value.
   */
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
