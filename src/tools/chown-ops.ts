import type { BigIntStats, Stats } from 'node:fs';
import { walkAll, type WalkEntry } from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

export interface OwnedTarget {
  readonly requested: string;
  readonly target: ResolvedTarget;
}

export interface Ownership {
  readonly gid: number | undefined;
  readonly uid: number | undefined;
}

export interface ChownEntry {
  readonly directory: boolean;
  readonly full: string;
  readonly outside: boolean;
  readonly requested: string;
}

/**
 * Walks traversal children below a directory target.
 *
 * @param ctx - Run context.
 * @param target - Directory target.
 * @param noDereference - Whether to include symlinks.
 * @returns Child entries.
 */
const walkChildren = async (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
  noDereference: boolean,
): Promise<ChownEntry[]> => {
  const walkEntries: WalkEntry[] = await walkAll(target.full, {
    concurrency: ctx.concurrency,
    includeHidden: true,
    recursive: true,
    signal: ctx.signal,
  });

  // Traversal symlinks are skipped: their targets were never resolved or gated.
  return walkEntries
    .filter(
      (entry: DeepReadonly<WalkEntry>): boolean => noDereference
        || !entry.stats.isSymbolicLink(),
    )
    .map((entry: DeepReadonly<WalkEntry>): ChownEntry => ({
      directory: entry.stats.isDirectory(),
      full: entry.path,
      outside: target.outside,
      requested: entry.path,
    }));
};

/**
 * Collects chown entries below all resolved targets.
 *
 * @param ctx - Run context.
 * @param targets - Resolved targets.
 * @param options - Recursion and dereference options.
 * @returns Entries in request order.
 */
export const collectEntries = async (
  ctx: DeepReadonly<RunContext>,
  targets: DeepReadonly<readonly OwnedTarget[]>,
  options: DeepReadonly<{ noDereference?: boolean; recursive?: boolean }>,
): Promise<ChownEntry[]> => {
  const entries: ChownEntry[] = [];
  const noDereference: boolean = options.noDereference ?? false;
  await eachSequential(targets, async ({ requested, target }): Promise<void> => {
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    entries.push({
      directory: stats.isDirectory(),
      full: target.full,
      outside: target.outside,
      requested,
    });
    if ((options.recursive ?? false) && stats.isDirectory()) {
      entries.push(...await walkChildren(
        ctx,
        target,
        noDereference,
      ));
    }
  });
  return entries;
};

/**
 * Builds permission entries for all collected targets.
 *
 * @param ctx - Run context.
 * @param entries - Collected entries.
 * @returns Permission entries.
 */
export const permissionEntries = function permissionEntries(
  ctx: DeepReadonly<RunContext>,
  entries: readonly ChownEntry[],
): { boundary: string; target: ResolvedTarget }[] {
  return entries.map((entry: ChownEntry): { boundary: string; target: ResolvedTarget } => ({
    boundary: ctx.sandbox.boundaryFor(entry.full, entry.directory ? 'directory' : 'file'),
    target: {
      full: entry.full,
      outside: entry.outside,
      realAncestor: entry.full,
      requested: entry.requested,
    },
  }));
};

/**
 * Changes ownership for one collected entry.
 *
 * @param entry - Collected entry.
 * @param ownership - Resolved ownership.
 * @param noDereference - Whether to change symlinks themselves.
 * @returns Nothing.
 */
export const changeOwner = async function changeOwner(
  entry: ChownEntry,
  ownership: Ownership,
  noDereference: boolean,
): Promise<void> {
  try {
    const stats: Stats = await fs.lstat(entry.full);
    const nextUid: number = ownership.uid ?? stats.uid;
    const nextGid: number = ownership.gid ?? stats.gid;
    if (noDereference) {
      await fs.lchown(
        entry.full,
        nextUid,
        nextGid,
      );
    } else {
      await fs.chown(
        entry.full,
        nextUid,
        nextGid,
      );
    }
  } catch (error: unknown) {
    throw fromErrno(error);
  }
};

/**
 * Applies ownership changes in bounded parallel.
 *
 * @param ctx - Run context.
 * @param entries - Collected entries.
 * @param ownership - Resolved ownership.
 * @param noDereference - Whether to change symlinks themselves.
 * @returns Nothing.
 */
export const applyOwnership = async (
  ctx: DeepReadonly<RunContext>,
  entries: DeepReadonly<readonly ChownEntry[]>,
  ownership: DeepReadonly<Ownership>,
  noDereference: boolean,
): Promise<void> => {
  await mapLimit(
    entries,
    ctx.concurrency,
    async (entry: DeepReadonly<ChownEntry>): Promise<void> => await changeOwner(
      entry,
      ownership,
      noDereference,
    ),
    ctx.signal,
  );
};
