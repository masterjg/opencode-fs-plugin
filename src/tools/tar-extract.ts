import * as tar from 'tar-stream';
import {
  archiveResult,
  extractionRoot,
  materializeArchiveEntry,
  planArchiveTarget,
  runArchiveExtraction,
  safeMemberPath,
} from '../core/archive-util.js';
import {
  gunzipAsync,
  type Input,
  type PlannedEntry,
} from './tar-common.js';
import type { RunContext, ToolResult } from '../core/types.js';
import { collect } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { throwIfAborted } from '../core/safe-output.js';
import { ZERO } from '../core/numbers.js';

/** Reads an archive and decompresses it when it is gzip-compressed. @param full - Archive path. @param useGzip - Whether to gunzip the bytes. @returns Archive bytes. */
export const readArchive = async function readArchive(full: string, useGzip: boolean): Promise<Buffer> {
  const raw: Buffer = await fs.readFile(full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  const buffer: Buffer = useGzip
    ? await gunzipAsync(raw).catch((error: unknown): never => {
      throw fromErrno(error);
    })
    : raw;
  return buffer;
};

/** Runs a callback for every archive entry after collecting its bytes. @param ctx - Run context. @param buffer - Archive bytes. @param visit - Per-entry consumer. @returns Resolves after the archive is consumed. */
const eachTarEntry = async function eachTarEntry(
  ctx: DeepReadonly<RunContext>,
  buffer: DeepReadonly<Buffer>,
  visit: (header: DeepReadonly<tar.Header>, data: DeepReadonly<Buffer>) => void | Promise<void>,
): Promise<void> {
  const extract: tar.Extract = tar.extract();
  extract.end(buffer);
  for await (const entry of extract) {
    throwIfAborted(ctx.signal);
    const pending: void | Promise<void> = visit(entry.header, await collect(entry));
    if (typeof pending !== 'undefined') {
      await pending;
    }
  }
};

/** Lists the entry names stored in an archive. @param ctx - Run context. @param input - Validated tar input. @param buffer - Archive bytes. @returns The listing result. */
export const listArchive = async function listArchive({
  ctx,
  input,
  buffer,
}: DeepReadonly<{
  readonly buffer: Buffer;
  readonly ctx: RunContext;
  readonly input: Input;
}>): Promise<ToolResult> {
  const names: string[] = [];
  await eachTarEntry(ctx, buffer, (header: DeepReadonly<tar.Header>): void => {
    names.push(header.name);
  });
  return archiveResult(
    input.archive,
    names,
    true,
  );
};

/** Maps a tar header type to an extraction entry kind. @param header - Tar header. @returns The entry kind. */
const entryKind = function entryKind(header: DeepReadonly<tar.Header>): 'file' | 'directory' | 'symlink' {
  if (header.type === 'directory') {
    return 'directory';
  }
  if (header.type === 'symlink') {
    return 'symlink';
  }
  return 'file';
};

/** Parses entries and resolves each destination before any write happens. @param ctx - Run context. @param buffer - Archive bytes. @param input - Validated tar input. @param destRoot - Extraction root path. @returns Planned entries in archive order. @remarks Entry data streams through tar-stream as it is parsed. */
const plannedEntry = async function plannedEntry(
  ctx: DeepReadonly<RunContext>,
  destRoot: string,
  header: DeepReadonly<tar.Header>,
  data: DeepReadonly<Buffer>,
  input: DeepReadonly<Input>,
): Promise<PlannedEntry | undefined> {
  const name: string | undefined = safeMemberPath(header.name, input.stripComponents ?? ZERO);
  if (typeof name === 'undefined') {
    return NO_VALUE;
  }
  const kind: 'file' | 'directory' | 'symlink' = entryKind(header);
  const target: ResolvedTarget = await planArchiveTarget(
    ctx,
    destRoot,
    name,
    kind,
    header.linkname,
  );
  return {
    data,
    header,
    kind,
    name,
    target,
  };
};
const planEntries = async function planEntries(
  ctx: DeepReadonly<RunContext>,
  destRoot: string,
  buffer: DeepReadonly<Buffer>,
  input: DeepReadonly<Input>,
): Promise<PlannedEntry[]> {
  const planned: PlannedEntry[] = [];
  await eachTarEntry(
    ctx,
    buffer,
    async (header: DeepReadonly<tar.Header>, data: DeepReadonly<Buffer>): Promise<void> => {
      const item: PlannedEntry | undefined = await plannedEntry(
        ctx,
        destRoot,
        header,
        data,
        input,
      );
      if (typeof item !== 'undefined') {
        planned.push(item);
      }
    },
  );
  return planned;
};

/** Creates the extraction root when it does not exist yet. @param ctx - Run context. @param destRoot - Extraction root path. @returns Nothing. */
const ensureDirectory = async (ctx: DeepReadonly<RunContext>, destRoot: string): Promise<void> => {
  await ctx.sandbox.lstat(destRoot).catch(async (): Promise<void> => {
    await fs.mkdir(destRoot, { recursive: true });
  });
};

/** Extracts and materializes every entry of an archive. Destinations are planned before the first write. @param ctx - Run context. @param input - Validated tar input. @param buffer - Archive bytes. @returns The extraction result. */
export const extractArchive = async (
  ...[
    ctx,
    input,
    buffer,
  ]: DeepReadonly<[
    RunContext,
    Input,
    Buffer,
  ]>
): Promise<ToolResult> => {
  const destTarget: ResolvedTarget = await extractionRoot(ctx, input.directory);
  const destRoot: string = destTarget.full;
  const planned: PlannedEntry[] = await planEntries(
    ctx,
    destRoot,
    buffer,
    input,
  );
  const names: string[] = await runArchiveExtraction(ctx, {
    modeOf: (item: DeepReadonly<PlannedEntry>): number => item.header.mode,
    nameOf: (item: DeepReadonly<PlannedEntry>): string => item.name,
    plan: async (item: DeepReadonly<PlannedEntry>): Promise<PlannedEntry> => await Promise.resolve(item),
    prepare: async (): Promise<void> => await ensureDirectory(ctx, destRoot),
    root: destTarget,
    sources: planned,
    write: async (item: DeepReadonly<PlannedEntry>): Promise<void> => {
      await materializeArchiveEntry(ctx, {
        data: item.data,
        kind: item.kind,
        linkname: item.header.linkname,
        mode: item.header.mode,
        target: item.target,
      });
    },
  });
  return archiveResult(input.archive, names);
};
