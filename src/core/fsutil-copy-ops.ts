import * as path from "node:path";
import { assertNotSymlink, type CopyLimiter, type CopyOptions, lstatOptional } from "./fsutil-copy-base.js";
import type { BigIntStats, Stats } from "node:fs";
import { type FileStats, num, syscall } from "./fsutil-core.js";
import { ONE, ZERO } from "./numbers.js";
import { bitwiseAnd } from "./bitwise.js";
import type { DeepReadonly } from "./readonly.js";
import { fs } from "./runtime.js";
import { FsError } from "./errors.js";
import { OCTAL_7777 } from "./numbers-base.js";

/** Copies one source entry to a destination entry. */
type CopyEntry = (src: (string), dest: (string), options: (DeepReadonly<CopyOptions>)) => ((Promise<number>));

/**
 * Copies the entries of one directory with bounded parallel workers.
 *
 * @param src -
 * @param dest -
 * @param entries -
 * @param options -
 * @param copy -
 * @returns
 */
const copyEntries = (async (src: (string), dest: (string), entries: (readonly string[]), options: (DeepReadonly<CopyOptions>), copy: (CopyEntry)): ((Promise<number>)) => {
  const parallelism: number = Math.max(ONE, options.concurrency);
  let index: number = 0;
  const copyNext = (async (copied: (number)): ((Promise<number>)) => {
    const current: number = index;
    index += ONE;
    if (current >= entries.length) {return copied;}
    const name: string = String(entries[current]);
    const next: number = copied + await copy(
      path.join(src, name),
      path.join(dest, name),
      options,
    );
    return await copyNext(next);
  });
  const workers: Promise<number>[] = Array.from({ length: Math.min(parallelism, entries.length) }, async () : ((Promise<number>)) => await copyNext(ZERO));
  return (await Promise.all(workers)).reduce((sum: (number), value: (number)) : ((number)) => sum + value, ZERO);
});

/**
 * Creates the parent directory of a destination path.
 *
 * @param dest -
 * @returns
 */
export const ensureParent = (async (dest: (string)): ((Promise<void>)) => {
  await syscall(async () : ((Promise<string | undefined>)) => await fs.mkdir(path.dirname(dest), { recursive: true }));
});
/**
 * Rejects a copy whose destination is the source file itself.
 *
 * @param src -
 * @param stats -
 * @param existing -
 */
export const assertDistinctFiles = ((src: (string), stats: (DeepReadonly<Stats>), existing: (DeepReadonly<Stats | BigIntStats | undefined>)): ((void)) => {
  if (typeof existing === "undefined") {return;}
  if (num(existing.dev) === num(stats.dev) && num(existing.ino) === num(stats.ino)) {
    throw new FsError(`"${src}" and destination are the same file.`, "invalid");
  }
});

/**
 * Applies source ownership and mode metadata to a path.
 *
 * @param dest -
 * @param stats -
 * @returns
 */
export const preserve = (async (dest: (string), stats: (DeepReadonly<Awaited<ReturnType<typeof fs.stat>>>)): ((Promise<void>)) => {
  const current: FileStats = await syscall(async () : ((Promise<FileStats>)) => await fs.lstat(dest), "io");
  if (current.isSymbolicLink()) {
    throw new FsError(`Refusing to preserve metadata through symbolic link: "${dest}".`, "invalid");
  }
  await syscall(async () : ((Promise<void>)) => {
    await fs.chmod(dest, bitwiseAnd(num(stats.mode), OCTAL_7777));
    await fs.utimes(
      dest,
      stats.atime,
      stats.mtime,
    );
  }, "io");
});

interface CopyDirectoryRequest {
  readonly copy: CopyEntry;
  readonly dest: string;
  readonly limit: CopyLimiter;
  readonly options: DeepReadonly<CopyOptions>;
  readonly src: string;
  readonly stats: DeepReadonly<Stats>;
}

/**
 * Copies one directory subtree.
 *
 * @param request - Source, destination, stats, options and helpers.
 * @returns Number of copied entries including the directory.
 */
export const copyDirectory = (async (request: (DeepReadonly<CopyDirectoryRequest>)): ((Promise<number>)) => {
  const { copy, dest, limit, options, src, stats } = request;
  if (!(options.recursive ?? false)) {
    throw new FsError(`"${src}" is a directory; recursive is required.`, "not-file");
  }
  const existing: Stats | BigIntStats | undefined = await lstatOptional(dest, limit);
  assertNotSymlink(dest, existing);
  await limit(async () : ((Promise<string | undefined>)) => await syscall(async () : ((Promise<string | undefined>)) => await fs.mkdir(dest, { recursive: true })));
  const entries: string[] = await limit(async () : ((Promise<string[]>)) => await syscall(async () : ((Promise<string[]>)) => await fs.readdir(src)));
  const copied: number = await copyEntries(
    src,
    dest,
    entries,
    options,
    copy,
  );
  if ((options.preserve ?? false)) {await limit(async () : ((Promise<void>)) => await preserve(dest, stats));}
  return ONE + copied;
});
