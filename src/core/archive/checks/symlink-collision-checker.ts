import * as path from 'node:path';
import type { EntryKind as ArchiveEntryKind } from '../shared/entry-kind.js';
import type { Plan as ArchivePlan } from '../extraction/plan.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const SYMLINK: ArchiveEntryKind = 'symlink';

/** Rejects extraction plans with symlink collisions or symlink descendants. */
export class SymlinkCollisionChecker {
  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  private readonly zero: number = Digits.zero;

  public check(plans: readonly ArchivePlan[]): void {
    const links: Set<string> = this.symlinkTargets(plans);
    if (links.size === this.zero) {
      return;
    }
    const seenLinks: Set<string> = new Set<string>();
    for (const plan of plans) {
      this.assertMember(
        plan,
        links,
        seenLinks,
      );
    }
  }

  private assertMember(
    plan: ArchivePlan,
    links: Ro<ReadonlySet<string>>,
    seenLinks: Ro<Set<string>>,
  ): void {
    const full: string = plan.target.full;
    if (links.has(full)) {
      if (plan.kind !== this.symlinkKind || seenLinks.has(full)) {
        throw new FsError(
          `Blocked archive path: "${full}" collides with a symlink member.`,
          'archive',
        );
      }
      seenLinks.add(full);
    }
    for (
      let parent: string = path.dirname(full);
      parent !== path.dirname(parent);
      parent = path.dirname(parent)
    ) {
      if (links.has(parent)) {
        throw new FsError(
          `Blocked archive path: "${full}" is beneath a symlink member.`,
          'archive',
        );
      }
    }
  }

  private symlinkTargets(plans: readonly ArchivePlan[]): Set<string> {
    return new Set(plans
      .filter((plan: ArchivePlan): boolean => plan.kind === this.symlinkKind)
      .map((plan: ArchivePlan): string => plan.target.full));
  }
}
