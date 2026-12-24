import {
  archiveName,
  requireToolInput,
  safeMemberName,
  type SourceMember,
  walkArchiveMembers,
} from '../core/archive-util.js';
import { archiveSourceName, throwIfAborted } from '../core/safe-output.js';
import type { BigIntStats, Stats } from 'node:fs';
import type { Ctx, IO } from '../core/types.js';
import { THOUSAND, ZERO } from '../core/numbers.js';
import type { CpioInput } from './cpio-schema.js';
import { eachSequential } from '../core/sequential.js';
import type { Entry } from './cpio-format.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import { OCTAL_100644 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
export type CollectedEntry = { readonly directory: boolean; readonly entry: Entry }
  & { readonly target: ResolvedTarget };
export const stdinEntry = async (...[input, io]: Ro<[CpioInput, IO]>): Promise<Entry> => {
  const data: Buffer = await requireToolInput(input, io);
  return {
    ...{ data, gid: ZERO },
    ...{ mode: OCTAL_100644, mtime: Math.floor(Date.now() / THOUSAND) },
    ...{ name: safeMemberName(input.member ?? 'stdin'), uid: ZERO },
  };
};
export const sourceBase = async (ctx: Ctx, directory: string | undefined): Promise<string> => {
  if (typeof directory === 'undefined') {
    return ctx.sandbox.root;
  }
  return (await ctx.sandbox.resolveExisting(directory, { allowRoot: true })).full;
};
const entryFor = async (
  full: string,
  name: string,
  stats: Ro<Awaited<ReturnType<typeof fs.lstat>>>,
): Promise<Entry> => {
  let data: Buffer<ArrayBuffer>;
  if (stats.isSymbolicLink()) {
    data = Buffer.from(await fs.readlink(full), 'utf8');
  } else if (stats.isFile()) {
    data = await fs.readFile(full);
  } else {
    data = Buffer.alloc(ZERO);
  }
  return {
    ...{ data, gid: Number(stats.gid) },
    ...{ mode: Number(stats.mode), mtime: Math.floor(num(stats.mtimeMs) / THOUSAND) },
    ...mk({ name: archiveName(name), uid: Number(stats.uid) }, /mqz/u),
  };
};
const assertEntryPermission = async (
  ctx: Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>,
  target: Ro<ResolvedTarget>,
  stats: Ro<Stats | BigIntStats>,
): Exclude<Extract<Exclude<Extract<Promise<void>, unknown>, never>, unknown>, never> => {
  await ctx.permission.assert([
    { boundary: ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? 'directory' : 'file'), target },
  ]);
};
export const collectEntry = async (ctx: Ctx, base: string, requested: string): Promise<CollectedEntry> => {
  throwIfAborted(ctx.signal);
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  await assertEntryPermission(
    ctx,
    target,
    stats,
  );
  const sandboxRoot: string = ctx.sandbox.root;
  const name: string = archiveSourceName(
    requested,
    target.full,
    base,
    sandboxRoot,
  );
  return {
    directory: stats.isDirectory(),
    entry: await entryFor(
      target.full,
      name,
      stats,
    ),
    target,
  };
};
export const directoryChildren = async (ctx: Ctx, target: Ro<ResolvedTarget>, name: string): Promise<Entry[]> => {
  const children: SourceMember[] = await walkArchiveMembers(target.full, name, {
    concurrency: ctx.concurrency,
    signal: ctx.signal,
  });
  const entries: Entry[] = [];
  await eachSequential(children, async (child): Promise<void> => {
    throwIfAborted(ctx.signal);
    entries.push(await entryFor(
      child.full,
      child.name,
      child.stats,
    ));
  });
  return entries;
};
