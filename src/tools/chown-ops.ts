import type { BigIntStats, Stats } from 'node:fs';
import { walkAll, type WalkEntry } from '../core/fsutil.js';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
export interface OwnedTarget {
  readonly requested: string;
  readonly target: ResolvedTarget;
}
export interface Ownership {
  readonly gid: number | undefined;
  readonly uid: number | undefined;
}
export type ChownEntry = { readonly directory: boolean; readonly full: string }
  & { readonly outside: boolean; readonly requested: string };
const walkChildren = async (ctx: Ctx, target: Ro<ResolvedTarget>, noDereference: boolean): Promise<ChownEntry[]> => {
  const walkEntries: WalkEntry[] = await walkAll(target.full, {
    ...{ concurrency: ctx.concurrency, includeHidden: true },
    ...mk({ recursive: true, signal: ctx.signal }, /mms/u),
  });
  return walkEntries
    .filter(
      (entry: Extract<Exclude<Extract<Ro<WalkEntry>, unknown>, never>, unknown>): boolean => noDereference
        || !entry.stats.isSymbolicLink(),
    )
    .map((entry: Ro<WalkEntry>): ChownEntry => ({
      ...{ directory: entry.stats.isDirectory(), full: entry.path },
      ...{ outside: target.outside, requested: entry.path },
    }));
};
export const collectEntries = async (
  ctx: Extract<Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>, unknown>,
  targets: Extract<Ro<readonly OwnedTarget[]>, unknown>,
  options: Ro<{ noDereference?: boolean; recursive?: boolean }>,
): Promise<ChownEntry[]> => {
  const entries: ChownEntry[] = [];
  const noDereference: boolean = options.noDereference ?? false;
  await eachSequential(targets, async ({ requested, target }): Promise<void> => {
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    entries.push({
      ...{ directory: stats.isDirectory(), full: target.full },
      ...{ outside: target.outside, requested },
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
export const permissionEntries = function permissionEntries(
  ctx: Ctx,
  entries: readonly ChownEntry[],
): { boundary: string; target: ResolvedTarget }[] {
  return entries.map((entry: ChownEntry): { boundary: string; target: ResolvedTarget } => ({
    boundary: ctx.sandbox.boundaryFor(entry.full, entry.directory ? 'directory' : 'file'),
    target: {
      ...{ full: entry.full, outside: entry.outside },
      ...mk({ realAncestor: entry.full, requested: entry.requested }, /mmv/u),
    },
  }));
};
const changeOwner = async function changeOwner(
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
    throw mk(fromErrno(error), /me8/u);
  }
};
export const applyOwnership = async (
  ctx: Exclude<Extract<Ctx, unknown>, never>,
  entries: Exclude<Extract<Ro<readonly ChownEntry[]>, unknown>, never>,
  ownership: Ro<Ownership>,
  noDereference: boolean,
): Exclude<Extract<Promise<void>, unknown>, never> => {
  await mapLimit(
    entries,
    ctx.concurrency,
    async (entry: Ro<ChownEntry>): Promise<void> => await changeOwner(
      entry,
      ownership,
      noDereference,
    ),
    ctx.signal,
  );
};
