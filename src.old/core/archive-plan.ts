import * as path from 'node:path';
import { isSubpath, optionalLstat } from './fsutil.js';
import type { ResolvedTarget, Sandbox } from './sandbox.js';
import type { fs } from './runtime.js';
import { FsError } from './errors.js';
import { outputBoundary } from './file-output.js';
import type { PermissionGate } from './permissions.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';

export type ArchiveEntryKind = 'file' | 'directory' | 'symlink';
const assertArchiveTargetKind = (
  destination: string,
  kind: ArchiveEntryKind,
  stats: Ro<Awaited<ReturnType<typeof fs.lstat>> | undefined>,
): void => {
  if (typeof stats === 'undefined') {
    return;
  }
  if (stats.isSymbolicLink()) {
    throw new FsError(`Blocked archive path: "${destination}" is a symbolic link.`, 'archive');
  }
  if (kind === 'symlink') {
    throw new FsError(`Blocked archive path: "${destination}" already exists.`, 'archive');
  }
};
type ArchiveTargetArgs = Ro<Sandbox>;
export const resolveArchiveTarget = async (
  sandbox: Readonly<ArchiveTargetArgs>,
  root: string,
  destination: string,
  kind: ArchiveEntryKind,
): Promise<ResolvedTarget> => {
  const target: ResolvedTarget = await sandbox.resolveForCreate(destination);
  assertArchiveTargetKind(
    destination,
    kind,
    await optionalLstat(target.full),
  );
  if (!isSubpath(root, target.full) && !target.outside) {
    throw new FsError(`Blocked archive path: "${destination}" escapes the extraction root.`, 'archive');
  }
  return target;
};
export interface ArchivePlan {
  readonly kind: ArchiveEntryKind;
  readonly target: ResolvedTarget;
}
export const assertArchivePlan = async (
  gate: Ro<PermissionGate>,
  plans: Ro<readonly ArchivePlan[]>,
  root: Ro<{ boundary: string; target: ResolvedTarget }>,
): Promise<void> => {
  const entries: { boundary: string; target: ResolvedTarget }[] = plans.map(
    ({ target, kind }: Ro<ArchivePlan>): { boundary: string; target: ResolvedTarget } => ({
      boundary: kind === 'directory' ? target.full : outputBoundary(target.full),
      target,
    }),
  );
  entries.push(root);
  await gate.assert(entries);
};
export const finalDirectoryPlans = function finalDirectoryPlans<
  T extends { kind: ArchiveEntryKind; target: ResolvedTarget },
>(plans: readonly T[]): T[] {
  const last: Map<string, T> = new Map<string, T>();
  for (const plan of plans) {
    if (plan.kind === 'directory') {
      last.set(plan.target.full, plan);
    }
  }
  return [...last.values()].sort(
    (left: T, right: T): number => right.target.full.split(path.sep).length - left.target.full.split(path.sep).length,
  );
};
const symlinkTargets = (plans: Ro<readonly ArchivePlan[]>): Set<string> => new Set(
  plans
    .filter((plan: Ro<ArchivePlan>): boolean => plan.kind === 'symlink')
    .map((plan: Ro<ArchivePlan>): string => plan.target.full),
);
const assertSymlinkMember = (
  plan: Ro<ArchivePlan>,
  links: Ro<ReadonlySet<string>>,
  seenLinks: Ro<Set<string>>,
): void => {
  const full: string = plan.target.full;
  if (links.has(full)) {
    if (plan.kind !== 'symlink' || seenLinks.has(full)) {
      throw new FsError(`Blocked archive path: "${full}" collides with a symlink member.`, 'archive');
    }
    seenLinks.add(full);
  }
  for (let parent: string = path.dirname(full); parent !== path.dirname(parent); parent = path.dirname(parent)) {
    if (links.has(parent)) {
      throw new FsError(`Blocked archive path: "${full}" is beneath a symlink member.`, 'archive');
    }
  }
};
export const assertArchiveSymlinkPlan = (plans: Ro<readonly ArchivePlan[]>): void => {
  const links: Set<string> = symlinkTargets(plans);
  if (links.size === ZERO) {
    return;
  }
  const seenLinks: Set<string> = new Set<string>();
  for (const plan of plans) {
    assertSymlinkMember(
      plan,
      links,
      seenLinks,
    );
  }
};
