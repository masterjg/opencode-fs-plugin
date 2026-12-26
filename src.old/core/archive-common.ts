import * as path from 'node:path';
import {
  type ArchiveEntryKind,
  resolveOutputTarget,
  throwIfAborted,
} from './safe-output.js';
import type { BigIntStats, Stats } from 'node:fs';
import type { Ctx, IO } from './types.js';
import { fromErrno, FsError } from './errors.js';
import {
  OCTAL_040000,
  OCTAL_120000,
  OCTAL_170000,
} from './numbers-base.js';
import { bitwiseAnd } from './bitwise.js';
import { collect } from './stream.js';
import { fs } from './runtime.js';
import { NO_VALUE } from './absent.js';
import type { ResolvedTarget } from './sandbox.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';

export type * from './archive-common-exports-0.js';
export type * from './archive-common-exports-1.js';
export interface ArchiveRequest { readonly stats: Stats | BigIntStats; readonly target: ResolvedTarget }

/** Resolves one archive input path and its filesystem stats. */
export const resolveArchiveRequest = async function resolveArchiveRequest(
  ctx: Ctx,
  requested: string,
): Promise<ArchiveRequest> {
  throwIfAborted(ctx.signal);
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  return { stats, target };
};
export const withFsErrors = async <T>(operation: () => Promise<T>): Promise<T> => await operation().catch(
  (error: unknown): never => {
    throw fromErrno(error);
  },
);
export const readArchiveFile = async (full: string): Promise<Buffer> => await withFsErrors(
  async (): Promise<Buffer> => await fs.readFile(full),
);
export const selectNamed = function selectNamed<T extends { readonly name: string }>(
  all: readonly T[],
  members: readonly string[] | undefined,
): T[] {
  if (typeof members === 'undefined') {
    return [...all];
  }
  const wanted: Set<string> = new Set<string>(members);
  return all.filter((entry: T): boolean => wanted.has(entry.name));
};
export const safeMemberName = (name: string): string => {
  const normalized: string = name.replaceAll('\\', '/').replace(/^\/+/u, '');
  const parts: string[] = normalized.split('/').filter((part: string): boolean => part !== '' && part !== '.');
  if (parts.length === ZERO || parts.includes('..')) {
    throw new FsError(`Unsafe archive member: "${name}".`, 'archive');
  }
  return parts.join('/');
};
export const safeMemberPath = (name: string, strip: number = ZERO): string | undefined => {
  if (name.includes('\0') || path.isAbsolute(name)) {
    throw new FsError(`Blocked archive path: ${name}`, 'archive');
  }
  const parts: string[] = name.split('/').filter((part: string): boolean => part.length > ZERO);
  if (parts.includes('..')) {
    throw new FsError(`Blocked archive path: ${name}`, 'archive');
  }
  const stripped: string[] = parts.slice(strip);
  return stripped.length === ZERO ? NO_VALUE : stripped.join(path.sep);
};
export const archiveName = (name: string): string => name.replaceAll(path.sep, '/');
export const archiveKindFromMode = (mode: number): ArchiveEntryKind => {
  if (bitwiseAnd(mode, OCTAL_170000) === OCTAL_040000) {
    return 'directory';
  }
  if (bitwiseAnd(mode, OCTAL_170000) === OCTAL_120000) {
    return 'symlink';
  }
  return 'file';
};
export const requireToolInput = async (input: { readonly input?: unknown }, io: Ro<IO>): Promise<Buffer> => {
  if (typeof input.input === 'undefined' && typeof io.stdin === 'undefined') {
    throw new FsError('create requires paths, input, or stdin.', 'invalid');
  }
  if (typeof io.stdin === 'undefined') {
    if (typeof input.input !== 'string') {
      throw new FsError('input must be a string.', 'invalid');
    }
    return Buffer.from(input.input, 'utf8');
  }
  return await collect(io.stdin);
};
export const resolveArchiveInput = async (
  ctx: Ctx,
  mode: 'create' | 'list' | 'extract',
  archive: string,
): Promise<ResolvedTarget> => {
  if (mode === 'create') {
    return await resolveOutputTarget(ctx.sandbox, archive);
  }
  return await ctx.sandbox.resolveFollow(archive);
};
export const extractionRoot = async (
  ctx: Ctx,
  directory: string = '.',
): Promise<ResolvedTarget> => await resolveOutputTarget(ctx.sandbox, directory);
