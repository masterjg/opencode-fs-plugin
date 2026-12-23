import type { BigIntStats, Stats } from 'node:fs';
import { type FileStats, optionalLstat } from './fsutil-core.js';
import type { DeepReadonly } from './readonly.js';
import { fs } from './runtime.js';
import { FsError } from './errors.js';

export type CopyLimiter = <T>(fn: () => Promise<T>) => Promise<T>;

/** Traversal switches shared by every copy operation. */
interface CopySwitches {
  readonly dereference?: boolean;
  readonly preserve?: boolean;
  readonly recursive?: boolean;
}

/** Destination switches shared by every copy operation. */
interface CopyReplace {
  readonly noClobber?: boolean;
  readonly update?: boolean;
}

export interface CopyOptions extends CopySwitches, CopyReplace {
  readonly concurrency: number;

  /** Shared syscall limiter for nested trees; never held across recursion. */
  readonly limiter?: CopyLimiter;

  /** Called when noClobber or update leaves an existing destination in place. */
  readonly onSkip?: () => void;
  readonly signal?: AbortSignal;
}

/**
 * Stats the copy source, following symlinks unless dereferencing is disabled.
 * @param src - Source path.
 * @param options - Copy switches.
 * @param limit - Syscall limiter.
 * @returns Source stats.
 */
export const sourceStats = async (
  src: string,
  { dereference }: DeepReadonly<CopyOptions>,
  limit: CopyLimiter,
): Promise<Stats> => await limit(async (): Promise<Stats> => {
  if (dereference ?? true) {
    return await fs.stat(src);
  }
  return await fs.lstat(src);
});

/** One `update` copy request. */
export type SkipRequest = Readonly<{
  dest: string;
  limit: CopyLimiter;
  options: CopyOptions;
  stats: DeepReadonly<Stats>;
}>;

/** One symbolic-link copy request. */
export type LinkJob = Readonly<{
  dest: string;
  limit: CopyLimiter;
  options: CopyOptions;
  src: string;
}>;

/**
 * Rejects a destination that is already a symbolic link.
 * @param dest - Destination path.
 * @param existing - Existing destination stats.
 */
export const assertNotSymlink = (dest: string, existing: DeepReadonly<Stats | BigIntStats | undefined>): void => {
  if (existing?.isSymbolicLink() ?? false) {
    throw new FsError(`Refusing to write through symbolic link: "${dest}".`, 'invalid');
  }
};

/** Shared options and limiter for a single copy step. */
export type CopyRun = Readonly<{ limit: CopyLimiter; options: CopyOptions }>;

/** One regular-file copy request. */
export type FileJob = CopyRun & Readonly<{ dest: string; stats: DeepReadonly<Stats> }>;

/**
 * Reports whether a noClobber copy must leave an existing destination alone.
 * @param options - Copy options.
 * @param existing - Existing destination stats.
 * @returns True when the destination is kept.
 */
export const skipNoClobber = (
  options: DeepReadonly<CopyOptions>,
  existing: DeepReadonly<Stats | BigIntStats | undefined>,
): boolean => {
  if (!(options.noClobber ?? false) || typeof existing === 'undefined') {
    return false;
  }
  options.onSkip?.();
  return true;
};

/**
 * Reports whether the source is a link copied as a link.
 * @param stats - Source stats.
 * @param options - Copy options.
 * @returns True when the source link is copied without following it.
 */
export const isLinkCopy = (
  stats: DeepReadonly<Stats>,
  options: DeepReadonly<CopyOptions>,
): boolean => stats.isSymbolicLink() && !(options.dereference ?? true);

/**
 * Stats a destination without following a final symlink.
 * @param dest - Destination path.
 * @param limit - Syscall limiter.
 * @returns Destination stats, or undefined when missing.
 */
export const lstatOptional = async (
  dest: string,
  limit: CopyLimiter,
): Promise<FileStats | undefined> => await limit(
  async (): Promise<FileStats | undefined> => await optionalLstat(dest),
);

/**
 * Reports whether an `update` copy must leave an existing destination alone.
 * @param run - Destination, source stats, options and limiter.
 * @returns True when the destination is kept.
 */
export const shouldSkipExisting = async ({
  dest,
  stats,
  options,
  limit,
}: DeepReadonly<SkipRequest>): Promise<boolean> => {
  if (!(options.update ?? false)) {
    return false;
  }
  const destStats: FileStats | undefined = await lstatOptional(dest, limit);
  if (typeof destStats !== 'undefined' && destStats.mtimeMs >= stats.mtimeMs) {
    options.onSkip?.();
    return true;
  }
  return false;
};

/**
 * Runs a callback immediately.
 * @param fn - Callback to run.
 * @returns The callback result.
 */
export const immediate = async function immediate<T>(fn: () => Promise<T>): Promise<T> {
  return await fn();
};
