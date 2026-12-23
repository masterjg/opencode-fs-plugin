import {
  copyFile,
  copyLink,
} from './fsutil-copy-entry.js';
import {
  type CopyLimiter,
  type CopyOptions,
  immediate,
  isLinkCopy,
  shouldSkipExisting,
  sourceStats,
} from './fsutil-copy-base.js';
import { assertNotAborted } from './traversal/walk.js';
import { copyDirectory } from './fsutil-copy-ops.js';
import type { DeepReadonly } from './readonly.js';
import { NO_VALUE } from './absent.js';
import type { Stats } from 'node:fs';
import { ZERO } from './numbers.js';

type CopyTreeFn = (
  src: string,
  dest: string,
  options: DeepReadonly<CopyOptions>,
) => Promise<number>;

/** One tree copy request with its recursive copier. */
interface CopyTreeEntryRequest {
  readonly copy: CopyTreeFn;
  readonly dest: string;
  readonly limit: CopyLimiter;
  readonly options: DeepReadonly<CopyOptions>;
  readonly src: string;
  readonly stats: DeepReadonly<Stats>;
}

/**
 * Reports whether an existing destination means the tree copy is skipped.
 * @param request - Tree copy request.
 * @returns True when the destination is kept.
 */
const shouldSkipTree = async (
  request: DeepReadonly<CopyTreeEntryRequest>,
): Promise<boolean> => await shouldSkipExisting({
  dest: request.dest,
  limit: request.limit,
  options: request.options,
  stats: request.stats,
});

/**
 * Copies a link or directory entry, returning undefined for regular files.
 * @param request - Tree copy request.
 * @returns Copied count, or undefined when copyTreeRegular should run.
 */
const copyTreeSpecial = async (request: DeepReadonly<CopyTreeEntryRequest>): Promise<number | undefined> => {
  const {
    copy,
    dest,
    limit,
    options,
    src,
    stats,
  } = request;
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
      copy,
      dest,
      limit,
      options,
      src,
      stats,
    });
  }
  return NO_VALUE;
};

/**
 * Copies one regular file entry of a tree copy.
 * @param request - Tree copy request.
 * @returns Number of copied entries.
 */
const copyTreeRegular = async (
  request: DeepReadonly<CopyTreeEntryRequest>,
): Promise<number> => await copyFile(
  request.src,
  request.dest,
  {
    limit: request.limit,
    options: request.options,
    stats: request.stats,
  },
);

/**
 * Applies the skip check and dispatches one tree copy request.
 * @param request - Tree copy request.
 * @returns Number of copied entries.
 */
const copyTreeEntry = async (request: DeepReadonly<CopyTreeEntryRequest>): Promise<number> => {
  if (await shouldSkipTree(request)) {
    return ZERO;
  }
  const copied: number | undefined = await copyTreeSpecial(request);
  if (typeof copied !== 'undefined') {
    return copied;
  }
  return await copyTreeRegular(request);
};

/**
 * Copies one path and, when it is a directory, its descendants.
 * @param src - Source path.
 * @param dest - Destination path.
 * @param options - Copy options.
 * @returns Number of copied entries.
 */
export const copyTree = async (src: string, dest: string, options: DeepReadonly<CopyOptions>): Promise<number> => {
  assertNotAborted(options.signal);
  const limit: CopyLimiter = options.limiter ?? immediate;
  const stats: Stats = await sourceStats(
    src,
    options,
    limit,
  );
  return await copyTreeEntry({
    copy: copyTree,
    dest,
    limit,
    options,
    src,
    stats,
  });
};
