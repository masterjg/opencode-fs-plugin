import {
  assertDistinctFiles,
  copyDirectory,
  ensureParent,
  preserve,
} from './fsutil-copy-ops.js';
import {
  assertNotSymlink,
  type CopyLimiter,
  type CopyOptions,
  type CopyRun,
  type FileJob,
  immediate,
  isLinkCopy,
  type LinkJob,
  lstatOptional,
  shouldSkipExisting,
  skipNoClobber,
  sourceStats,
} from './fsutil-copy-base.js';
import {
  type BigIntStats,
  constants,
  type Stats,
} from 'node:fs';
import { fromErrno, FsError } from './errors.js';
import { ONE, ZERO } from './numbers.js';
import { assertNotAborted } from './traversal/walk.js';
import type { DeepReadonly } from './readonly.js';
import { fs } from './runtime.js';
import { isExists } from './fsutil-core.js';

/**
 * Copies one symbolic link, replacing a destination unless noClobber is set.
 *
 * @param job -
 * @returns
 */
const copyLink = async (job: DeepReadonly<LinkJob>): Promise<number> => {
  const target: string = await job.limit(async (): Promise<string> => await fs.readlink(job.src));
  await job.limit(async (): Promise<void> => await ensureParent(job.dest));
  try {
    await job.limit(async (): Promise<void> => await fs.symlink(target, job.dest));
  } catch (error: unknown) {
    if (!isExists(error)) {
      throw fromErrno(error);
    }
    if (job.options.noClobber ?? false) {
      job.options.onSkip?.();
      return ZERO;
    }
    await job.limit(async (): Promise<void> => await fs.unlink(job.dest));
    await job.limit(async (): Promise<void> => await fs.symlink(target, job.dest));
  }
  return ONE;
};

/**
 * Copies file content, reporting a noClobber race as a skip, then applies
 * preserved metadata.
 *
 * @param src -
 * @param job -
 * @returns
 */
const copyFileFlags = (job: DeepReadonly<FileJob>): number => {
  if (job.options.noClobber ?? false) {
    return constants.COPYFILE_EXCL;
  }
  return ZERO;
};

const copyFileError = (job: DeepReadonly<FileJob>, error: unknown): number => {
  if (!(job.options.noClobber ?? false) || !isExists(error)) {
    throw fromErrno(error);
  }
  job.options.onSkip?.();
  return ZERO;
};

const copyFileContent = async (src: string, job: DeepReadonly<FileJob>): Promise<number> => {
  try {
    await job.limit(async (): Promise<void> => await fs.copyFile(
      src,
      job.dest,
      copyFileFlags(job),
    ));
  } catch (error: unknown) {
    return copyFileError(job, error);
  }
  if (job.options.preserve ?? false) {
    await job.limit(async (): Promise<void> => await preserve(job.dest, job.stats));
  }
  return ONE;
};

/**
 * Copies one regular file.
 *
 * @param src -
 * @param dest -
 * @param run -
 * @returns
 */
const copyFile = async (
  src: string,
  dest: string,
  run: DeepReadonly<CopyRun & Readonly<{ stats: Stats }>>,
): Promise<number> => {
  if (!run.stats.isFile()) {
    throw new FsError(`"${src}" is not a regular file or directory.`, 'unsupported');
  }
  const existing: Stats | BigIntStats | undefined = await lstatOptional(dest, run.limit);
  if (skipNoClobber(run.options, existing)) {
    return ZERO;
  }
  assertNotSymlink(dest, existing);
  assertDistinctFiles(
    src,
    run.stats,
    existing,
  );
  await run.limit(async (): Promise<void> => await ensureParent(dest));
  return await copyFileContent(src, { ...run, dest });
};

export const copyTree = async (src: string, dest: string, options: DeepReadonly<CopyOptions>): Promise<number> => {
  assertNotAborted(options.signal);
  const limit: CopyLimiter = options.limiter ?? immediate;
  const stats: Stats = await sourceStats(
    src,
    options,
    limit,
  );
  if (
    await shouldSkipExisting({
      dest,
      limit,
      options,
      stats,
    })
  ) {
    return ZERO;
  }
  if (isLinkCopy(stats, options)) {
    return await copyLink({
      dest,
      limit,
      options,
      src,
    });
  }
  if (stats.isDirectory()) {
    return await copyDirectory({
      copy: copyTree,
      dest,
      limit,
      options,
      src,
      stats,
    });
  }
  return await copyFile(src, dest, {
    limit,
    options,
    stats,
  });
};
