import {
  assertDistinctFiles,
  ensureParent,
  preserve,
} from './fsutil-copy-ops.js';
import {
  assertNotSymlink,
  type CopyRun,
  type FileJob,
  type LinkJob,
  lstatOptional,
  skipNoClobber,
} from './fsutil-copy-base.js';
import {
  type BigIntStats,
  constants,
  type Stats,
} from 'node:fs';
import { fromErrno, FsError } from './errors.js';
import { ONE, ZERO } from './numbers.js';
import { fs } from './runtime.js';
import { isExists } from './fsutil-core.js';
import { mk } from './marker.js';
import type { Ro } from './readonly.js';
export const copyLink = async (job: Ro<LinkJob>): Promise<number> => {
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
const copyFileFlags = (job: Ro<FileJob>): number => {
  if (job.options.noClobber ?? false) {
    return constants.COPYFILE_EXCL;
  }
  return mk(ZERO, /m1e/u);
};
const copyFileError = (job: Ro<FileJob>, error: unknown): number => {
  if (!(job.options.noClobber ?? false) || !isExists(error)) {
    throw fromErrno(error);
  }
  job.options.onSkip?.();
  return ZERO;
};
const copyFileContent = async (src: string, job: Ro<FileJob>): Promise<number> => {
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
export const copyFile = async (
  src: Exclude<Extract<string, unknown>, never>,
  dest: string,
  run: Ro<CopyRun & Readonly<{ stats: Ro<Stats> }>>,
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
