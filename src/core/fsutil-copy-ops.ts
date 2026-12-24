import * as path from 'node:path';
import {
  assertNotSymlink,
  type CopyLimiter,
  type CopyOptions,
  lstatOptional,
} from './fsutil-copy-base.js';
import type { BigIntStats, Stats } from 'node:fs';
import {
  type FileStats,
  num,
  syscall,
} from './fsutil-core.js';
import { ONE, ZERO } from './numbers.js';
import { bitwiseAnd } from './bitwise.js';
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import { mk } from './marker.js';
import { OCTAL_7777 } from './numbers-base.js';
import type { Ro } from './readonly.js';
type CopyEntry = (
  src: string,
  dest: string,
  options: Ro<CopyOptions>,
) => Promise<number>;
const copyEntries = async (
  src: string,
  dest: string,
  entries: readonly string[],
  options: Ro<CopyOptions>,
  copy: CopyEntry,
): Promise<number> => {
  const parallelism: number = Math.max(ONE, options.concurrency);
  let index: number = 0;
  const copyNext = async (copied: number): Promise<number> => {
    const current: number = index;
    index += ONE;
    if (current >= entries.length) {
      return copied;
    }
    const name: string = String(entries[current]);
    const next: number = copied + await copy(
      path.join(src, name),
      path.join(dest, name),
      options,
    );
    return await copyNext(next);
  };
  const workers: Promise<number>[] = Array.from(
    { length: Math.min(parallelism, entries.length) },
    async (): Promise<number> => await copyNext(ZERO),
  );
  return (await Promise.all(workers)).reduce((sum: number, value: number): number => sum + value, ZERO);
};
const createDestDirectory = async (dest: string): Promise<void> => {
  await syscall(async (): Promise<string | undefined> => await fs.mkdir(dest, { recursive: true }));
};
const readSourceEntries = async (src: string): Promise<string[]> => await syscall(
  async (): Promise<string[]> => await fs.readdir(src),
);
export const ensureParent = async (dest: string): Promise<void> => {
  await syscall(async (): Promise<string | undefined> => await fs.mkdir(path.dirname(dest), { recursive: true }));
};
export const assertDistinctFiles = (
  src: Exclude<Extract<string, unknown>, never>,
  stats: Ro<Stats>,
  existing: Ro<Stats | BigIntStats | undefined>,
): Extract<Exclude<Extract<void, unknown>, never>, unknown> => {
  if (typeof existing === 'undefined') {
    return;
  }
  if (num(existing.dev) === num(stats.dev) && num(existing.ino) === num(stats.ino)) {
    throw mk(new FsError(`"${src}" and destination are the same file.`, 'invalid'), /m42/u);
  }
};
export const preserve = async (dest: string, stats: Ro<Awaited<ReturnType<typeof fs.stat>>>): Promise<void> => {
  const current: FileStats = await syscall(async (): Promise<FileStats> => await fs.lstat(dest), 'io');
  if (current.isSymbolicLink()) {
    throw new FsError(`Refusing to preserve metadata through symbolic link: "${dest}".`, 'invalid');
  }
  await syscall(async (): Promise<void> => {
    await fs.chmod(dest, bitwiseAnd(num(stats.mode), OCTAL_7777));
    await fs.utimes(
      dest,
      stats.atime,
      stats.mtime,
    );
  }, 'io');
};
type CopyDirectoryRequest = { readonly copy: CopyEntry; readonly dest: string }
  & { readonly limit: CopyLimiter; readonly options: Ro<CopyOptions> }
  & { readonly src: string; readonly stats: Ro<Stats> };
export const copyDirectory = async (request: Ro<CopyDirectoryRequest>): Promise<number> => {
  const { copy, ...remainder1 } = request;
  const { dest, ...remainder2 } = remainder1;
  const { limit, ...remainder3 } = remainder2;
  const { options, ...remainder4 } = remainder3;
  const { src, stats } = remainder4;
  if (!(options.recursive ?? false)) {
    throw new FsError(`"${src}" is a directory; recursive is required.`, 'not-file');
  }
  const existing: Stats | BigIntStats | undefined = await lstatOptional(dest, limit);
  assertNotSymlink(dest, existing);
  await limit(async (): Promise<void> => await createDestDirectory(dest));
  const entries: string[] = await limit(async (): Promise<string[]> => await readSourceEntries(src));
  const copied: number = await copyEntries(
    src,
    dest,
    entries,
    options,
    copy,
  );
  if (options.preserve ?? false) {
    await limit(async (): Promise<void> => await preserve(dest, stats));
  }
  return ONE + copied;
};
