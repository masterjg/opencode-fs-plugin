import * as path from "node:path";
import { isSubpath, optionalLstat } from "./fsutil.js";
import type { ResolvedTarget, Sandbox } from "./sandbox.js";
import type { DeepReadonly } from "./readonly.js";
import type { fs } from "./runtime.js";
import { FsError } from "./errors.js";
import { outputBoundary } from "./file-output.js";
import type { PermissionGate } from "./permissions.js";
import { ZERO } from "./numbers.js";

export type ArchiveEntryKind = "file" | "directory" | "symlink";
/**
 * Rejects an archive target that already exists as a link, or any existing
 * target for a link member.
 *
 * @param destination -
 * @param kind -
 * @param stats -
 */
const assertArchiveTargetKind = function assertArchiveTargetKind(
  destination: string,
  kind: ArchiveEntryKind,
  stats: DeepReadonly<Awaited<ReturnType<typeof fs.lstat>> | undefined>,
): void {
  if (typeof stats === "undefined") {return;}
  if (stats.isSymbolicLink()) {
    throw new FsError(`Blocked archive path: "${destination}" is a symbolic link.`, "archive");
  }
  if (kind === "symlink") {
    throw new FsError(`Blocked archive path: "${destination}" already exists.`, "archive");
  }
};

/**
 * Resolve an archive extraction destination in its canonical parent, refusing
 * an existing final symlink. A target that leaves the sandbox is allowed only
 * through the later bulk `external_directory` gate; one that stays inside the
 * sandbox but escapes the extraction root is refused here.
 *
 * @param sandbox -
 * @param root -
 * @param destination -
 * @param kind -
 * @returns
 */
export const resolveArchiveTarget = async function resolveArchiveTarget(
  sandbox: DeepReadonly<Sandbox>, root: string, destination: string, kind: ArchiveEntryKind,
): Promise<ResolvedTarget> {
  const target: ResolvedTarget = await sandbox.resolveForCreate(destination);
  assertArchiveTargetKind(
    destination,
    kind,
    await optionalLstat(target.full),
  );
  if (!isSubpath(root, target.full) && !target.outside) {
    throw new FsError(`Blocked archive path: "${destination}" escapes the extraction root.`, "archive");
  }
  return target;
};

export interface ArchivePlan {
  readonly kind: ArchiveEntryKind;
  readonly target: ResolvedTarget;
}

/** Assert one bulk permission request for all planned extraction targets.
 *
 * @param gate -
 * @param plans -
 * @param root -
 * @returns
 */
export const assertArchivePlan = async function assertArchivePlan(
  gate: DeepReadonly<PermissionGate>,
  plans: DeepReadonly<readonly ArchivePlan[]>,
  root: DeepReadonly<{ boundary: string ;target: ResolvedTarget; }>,
): Promise<void> {
  const entries: { boundary: string; target: ResolvedTarget; }[] = plans.map(({ target, kind }: DeepReadonly<ArchivePlan>) : { boundary: string; target: ResolvedTarget; } => ({
    boundary: kind === "directory" ? target.full : outputBoundary(target.full),
    target,
  }));
  entries.push(root);
  await gate.assert(entries);
};

/**
 * Directory plans to apply modes for: canonical target deduplicated with the
 * last archive entry winning, deepest path first.
 *
 * @param plans -
 * @returns
 */
export const finalDirectoryPlans = function finalDirectoryPlans<T extends { kind: ArchiveEntryKind ;target: ResolvedTarget; }>(
  plans: readonly T[],
): T[] {
  const last: Map<string, T> = new Map<string, T>();
  for (const plan of plans) {
    if (plan.kind === "directory") {last.set(plan.target.full, plan);}
  }
  return [...last.values()].sort(
    (left: T, right: T) : number => right.target.full.split(path.sep).length - left.target.full.split(path.sep).length,
  );
};

/**
 * Collects the canonical targets of every symlink member.
 *
 * @param plans -
 * @returns
 */
const symlinkTargets = function symlinkTargets(plans: DeepReadonly<readonly ArchivePlan[]>): Set<string> {
  return new Set(
    plans.filter((plan: DeepReadonly<ArchivePlan>) : boolean => plan.kind === "symlink").map((plan: DeepReadonly<ArchivePlan>) : string => plan.target.full),
  );
};

/**
 * Rejects one member that collides with, or lives beneath, a link member.
 *
 * @param plan -
 * @param links -
 * @param seenLinks -
 */
const assertSymlinkMember = function assertSymlinkMember(
  plan: DeepReadonly<ArchivePlan>,
  links: DeepReadonly<ReadonlySet<string>>,
  seenLinks: DeepReadonly<Set<string>>,
): void {
  const full: string = plan.target.full;
  if (links.has(full)) {
    if (plan.kind !== "symlink" || seenLinks.has(full)) {
      throw new FsError(`Blocked archive path: "${full}" collides with a symlink member.`, "archive");
    }
    seenLinks.add(full);
  }
  for (let parent: string = path.dirname(full); parent !== path.dirname(parent); parent = path.dirname(parent)) {
    if (links.has(parent)) {
      throw new FsError(`Blocked archive path: "${full}" is beneath a symlink member.`, "archive");
    }
  }
};

/**
 * Reject members that collide with, or live beneath, an archive-created
 * symlink. Such descendants would otherwise be written through the newly
 * created link during extraction.
 *
 * @param plans -
 */
export const assertArchiveSymlinkPlan = function assertArchiveSymlinkPlan(plans: DeepReadonly<readonly ArchivePlan[]>): void {
  const links: Set<string> = symlinkTargets(plans);
  if (links.size === ZERO) {return;}
  const seenLinks: Set<string> = new Set<string>();
  for (const plan of plans) {
    assertSymlinkMember(
      plan,
      links,
      seenLinks,
    );
  }
};
