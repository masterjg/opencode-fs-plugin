import {
  archiveName,
  requireToolInput,
  safeMemberName,
  type SourceMember,
  walkArchiveMembers,
  writeArchiveOutput,
} from '../core/archive-util.js';
import { archiveSourceName, throwIfAborted } from '../core/safe-output.js';
import type { BigIntStats, Stats } from 'node:fs';
import { encode, type Entry } from './cpio-format.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import { THOUSAND, ZERO } from '../core/numbers.js';
import type { CpioInput } from './cpio-schema.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { num } from '../core/fsutil.js';
import { OCTAL_100644 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';

interface CollectedEntry {
  readonly directory: boolean;
  readonly entry: Entry;
  readonly target: ResolvedTarget;
}

/** Builds the member record for inline text or piped stdin. Inline text wins over stdin when both are present. @param input - Validated cpio input. @param io - Tool IO carrying optional stdin. @returns The stdin member. @remarks The default member name is `stdin`. */
const stdinEntry = async (...[input, io]: DeepReadonly<[CpioInput, IO]>): Promise<Entry> => {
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

/** Resolves the directory that anchors created member names. @param ctx - Run context. @param directory - Requested base directory, or undefined for the sandbox root. @returns The base path. */
const sourceBase = async (ctx: DeepReadonly<RunContext>, directory: string | undefined): Promise<string> => {
  if (typeof directory === 'undefined') {
    return ctx.sandbox.root;
  }
  return (await ctx.sandbox.resolveExisting(directory, { allowRoot: true })).full;
};

/** Reads one filesystem entry into a cpio member record. @param full - Absolute source path. @param name - Archive member name. @param stats - Source lstat result. @returns The member record. */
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

/** Resolves and reads one requested source path. The returned record also reports whether the source is a directory. @param ctx - Run context. @param requested - Source path. @param base - Base used for the archive member name. @returns The member and whether it is a directory. @remarks Permission is asserted before the file is read. */
const collectEntry = async (
  ...[
    ctx,
    base,
    requested,
  ]: DeepReadonly<[
    RunContext,
    string,
    string,
  ]>
): Promise<CollectedEntry> => {
  throwIfAborted(ctx.signal);
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  await ctx.permission.assert([
    {
      boundary: ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? 'directory' : 'file'),
      target,
    },
  ]);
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

/** Reads every descendant of a directory as an archive member. @param ctx - Run context. @param target - Directory target. @param name - Archive member name of the directory. @returns Descendant records in walk order. */
const directoryChildren = async (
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

/** Collects stream input or filesystem members for a new archive. Directory sources contribute their descendants as well. @param ctx - Run context. @param input - Validated cpio input. @param io - Tool IO for stdin create. @returns Encoded member records in request order. @remarks Paths are walked in request order. */
const collectEntries = async (
  ctx: DeepReadonly<RunContext>,
  io: DeepReadonly<IO>,
  input: DeepReadonly<CpioInput>,
): Promise<Entry[]> => {
  if (typeof input.paths === 'undefined' || input.paths.length === ZERO) {
    return [await stdinEntry(input, io)];
  }
  const base: string = await sourceBase(ctx, input.directory);
  const entries: Entry[] = [];
  await eachSequential(input.paths, async (requested): Promise<void> => {
    const source: CollectedEntry = await collectEntry(
      ctx,
      base,
      requested,
    );
    entries.push(source.entry);
    if (source.directory) {
      entries.push(...await directoryChildren(
        ctx,
        source.target,
        source.entry.name,
      ));
    }
  });
  return entries;
};

/** Encodes and writes the requested cpio members. @param ctx - Run context. @param input - Validated cpio input. @param io - Tool IO for stdin create. @param archive - Resolved output target. @returns The creation result. */
export const writeCpio = async (
  ...[
    ctx,
    input,
    io,
    archive,
  ]: DeepReadonly<[
    RunContext,
    CpioInput,
    IO,
    ResolvedTarget,
  ]>
): Promise<ToolResult> => {
  const entries: Entry[] = await collectEntries(
    ctx,
    io,
    input,
  );
  throwIfAborted(ctx.signal);
  await writeArchiveOutput(
    ctx,
    archive.full,
    encode(entries),
  );
  const names: string[] = entries.map((entry: DeepReadonly<Entry>): string => entry.name);
  return textResult(input.verbose ?? false ? `${names.join('\n')}\n` : '', {
    archive: input.archive,
    members: names.length,
  });
};
