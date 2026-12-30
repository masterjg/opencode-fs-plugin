import { lsSupport } from '@support/tools/filesystem/ls-support.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { FileStats as StatFileStats } from '@/tools/filesystem/inspect/stat/file-stats.js';
import type { Input as StatInput } from '@/tools/filesystem/inspect/stat/input.js';
import type { View as StatView } from '@/tools/filesystem/inspect/stat/view.js';
import { statViewSupport } from '@support/fs/stat-view-support.js';

const DEFAULT_TIMESTAMP_MS = 0;

const EMPTY_FILE_BYTES = 0;

const MODE_FILE = 0o100644;

const BLKSIZE = 4096;

const DEFAULT_DATE = new Date('2024-01-02T03:04:05.000Z');

const NO_BLOCKS = 0;

const NO_DEVICE_ID = 0;

const NO_GROUP_ID = 0;

const NO_INODE = 0;

const NO_SPECIAL_DEVICE_ID = 0;

const NO_USER_ID = 0;

const SINGLE_LINK_COUNT = 1;

const DEFAULTS: StatFileStats = {
  ...statViewSupport.statFor('file'),
  atime: DEFAULT_DATE,
  atimeMs: DEFAULT_TIMESTAMP_MS,
  birthtime: DEFAULT_DATE,
  birthtimeMs: DEFAULT_TIMESTAMP_MS,
  blksize: BLKSIZE,
  blocks: NO_BLOCKS,
  ctime: DEFAULT_DATE,
  ctimeMs: DEFAULT_TIMESTAMP_MS,
  dev: NO_DEVICE_ID,
  gid: NO_GROUP_ID,
  ino: NO_INODE,
  mode: MODE_FILE,
  mtime: DEFAULT_DATE,
  mtimeMs: DEFAULT_TIMESTAMP_MS,
  nlink: SINGLE_LINK_COUNT,
  rdev: NO_SPECIAL_DEVICE_ID,
  size: EMPTY_FILE_BYTES,
  uid: NO_USER_ID,
};

/**
 * Builds synthetic stat fields with optional overrides.
 *
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
const stats = function stats(overrides: Ro<Partial<StatFileStats>> = {}): StatFileStats {
  const result: StatFileStats = { ...DEFAULTS };
  Object.assign(result, overrides);
  return result;
};

/**
 * Builds a synthetic stat formatting view.
 *
 * @param requested The requested input.
 * @param values The values input.
 * @param input The input argument.
 * @param link The link input.
 * @returns The resulting value.
 */
const view = function view(
  requested: string,
  values: Ro<StatFileStats>,
  input: Ro<StatInput> = {},
  link: string | undefined = NO_VALUE,
): StatView {
  return {
    full: `/work/${requested}`,
    input,
    link,
    requested,
    stats: values,
  };
};

/**
 * Shared stat fixtures extending the generic read fixture support.
 */
export const statSupport = {
  ...lsSupport,
  stats,
  view,
};
