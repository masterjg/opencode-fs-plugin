import { Digits } from '@/core/support/numbers/digits.js';
import { lsSupport } from './ls-support.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { FileStats as StatFileStats } from '@/tools/filesystem/inspect/stat/file-stats.js';
import type { Input as StatInput } from '@/tools/filesystem/inspect/stat/input.js';
import type { View as StatView } from '@/tools/filesystem/inspect/stat/view.js';
import { statViewSupport } from '@support/fs/stat-view-support.js';

const MODE_FILE = 0o100644;
const BLKSIZE = 4096;
const DEFAULT_DATE = new Date('2024-01-02T03:04:05.000Z');

const DEFAULTS: StatFileStats = {
  ...statViewSupport.statFor('file'),
  atime: DEFAULT_DATE,
  atimeMs: Digits.zero,
  birthtime: DEFAULT_DATE,
  birthtimeMs: Digits.zero,
  blksize: BLKSIZE,
  blocks: Digits.zero,
  ctime: DEFAULT_DATE,
  ctimeMs: Digits.zero,
  dev: Digits.zero,
  gid: Digits.zero,
  ino: Digits.zero,
  mode: MODE_FILE,
  mtime: DEFAULT_DATE,
  mtimeMs: Digits.zero,
  nlink: Digits.one,
  rdev: Digits.zero,
  size: Digits.zero,
  uid: Digits.zero,
};

/** Builds synthetic stat fields with optional overrides. */
const stats = function stats(overrides: Ro<Partial<StatFileStats>> = {}): StatFileStats {
  const result: StatFileStats = { ...DEFAULTS };
  Object.assign(result, overrides);
  return result;
};

/** Builds a synthetic stat formatting view. */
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

/** Shared stat fixtures extending the generic read fixture support. */
export const statSupport = {
  ...lsSupport,
  stats,
  view,
};
