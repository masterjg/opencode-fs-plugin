import {
  archiveName,
  requireToolInput,
  safeMemberName,
  type SourceMember,
  walkArchiveMembers,
} from '../core/archive-util.js';
import { archiveSourceName, throwIfAborted } from '../core/safe-output.js';
import type { BigIntStats, Stats } from 'node:fs';
import type { IO, RunContext } from '../core/types.js';
import { THOUSAND, ZERO } from '../core/numbers.js';
import type { CpioInput } from './cpio-schema.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import type { Entry } from './cpio-format.js';
import { fs } from '../core/runtime.js';
import { num } from '../core/fsutil.js';
import { OCTAL_100644 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';

export interface CollectedEntry {
  readonly directory: boolean;
  readonly entry: Entry;
  readonly target: ResolvedTarget;
}

/**
 * Builds the member record for inline text or piped stdin. Inline text wins over stdin when both are present.
 *
 * @param input - Validated cpio input.
 * @param io - Tool IO carrying optional stdin.
 * @returns The stdin member.
 * @remarks The default member name is `stdin`.
 */
export const stdinEntry = async (...[input, io]: DeepReadonly<[CpioInput, IO]>): Promise<Entry> => {
  const data: Buffer = await requireToolInput(input, io);
  return {
    data,
    gid: ZERO,
    mode: OCTAL_100644,
    mtime: Math.floor(Date.now() / THOUSAND),
    name: safeMemberName(input.member ?? 'stdin'),
    uid: ZERO,
  };
};

/**
 * Resolves the directory that anchors created member names.
 *
 * @param ctx - Run context.
 * @param directory - Requested base directory, or undefined for the sandbox root.
 * @returns The base path.
 */
export const sourceBase = async (ctx: DeepReadonly<RunContext>, directory: string | undefined): Promise<string> => {
  if (typeof directory === 'undefined') {
    return ctx.sandbox.root;
  }
  return (await ctx.sandbox.resolveExisting(directory, { allowRoot: true })).full;
};

/**
 * Reads one filesystem entry into a cpio member record.
 *
 * @param full - Absolute source path.
 * @param name - Archive member name.
 * @param stats - Source lstat result.
 * @returns The member record.
 */
const entryFor = async (
  full: string,
  name: string,
  stats: DeepReadonly<Awaited<ReturnType<typeof fs.lstat>>>,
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
    data,
    gid: Number(stats.gid),
    mode: Number(stats.mode),
    mtime: Math.floor(num(stats.mtimeMs) / THOUSAND),
    name: archiveName(name),
    uid: Number(stats.uid),
  };
};

/**
 * Asserts read permission for one source entry.
 *
 * @param ctx - Run context.
 * @param target - Resolved source target.
 * @param stats - Source lstat result.
 * @returns Nothing.
 */
const assertEntryPermission = async (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
  stats: DeepReadonly<Stats | BigIntStats>,
): Promise<void> => {
  await ctx.permission.assert([
    {
      boundary: ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? 'directory' : 'file'),
      target,
    },
  ]);
};

/**
 * Resolves and reads one requested source path. The returned record also reports whether the source is a directory.
 *
 * @param ctx - Run context.
 * @param base - Base used for the archive member name.
 * @param requested - Source path.
 * @returns The member and whether it is a directory.
 * @remarks Permission is asserted before the file is read.
 */
export const collectEntry = async (
  ctx: DeepReadonly<RunContext>,
  base: string,
  requested: string,
): Promise<CollectedEntry> => {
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

/**
 * Reads every descendant of a directory as an archive member.
 *
 * @param ctx - Run context.
 * @param target - Directory target.
 * @param name - Archive member name of the directory.
 * @returns Descendant records in walk order.
 */
export const directoryChildren = async (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
  name: string,
): Promise<Entry[]> => {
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
