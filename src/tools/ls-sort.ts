import * as path from 'node:path';
import type {
  Entry,
  Input,
  SortKey,
} from './ls-types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { num } from '../core/fsutil.js';
import { versionCompare } from './sort.js';
import { ZERO } from '../core/numbers.js';

/**
 * Compare entries by file extension.
 *
 * @param left - Left entry.
 * @param right - Right entry.
 * @returns Extension comparison.
 */
const compareByExtension = function compareByExtension(
  left: DeepReadonly<Entry>,
  right: DeepReadonly<Entry>,
): number {
  return path.extname(left.name).localeCompare(path.extname(right.name));
};

/**
 * Compare entries by the requested sort key.
 *
 * @param left - Left entry.
 * @param right - Right entry.
 * @param sortBy - Sort key.
 * @param input - Tool input.
 * @returns Comparison result.
 */
const compareByKey = function compareByKey(
  left: DeepReadonly<Entry>,
  right: DeepReadonly<Entry>,
  sortBy: SortKey,
  input: DeepReadonly<Input>,
): number {
  if (input.versionSort ?? false) {
    return versionCompare(left.name, right.name);
  }
  if (sortBy === 'size') {
    return num(left.stats.size) - num(right.stats.size);
  }
  if (sortBy === 'time') {
    return num(left.stats.mtimeMs) - num(right.stats.mtimeMs);
  }
  return left.name.localeCompare(right.name);
};

/**
 * Build the comparator for the requested options.
 *
 * @param input - Tool input.
 * @param sortBy - Sort key.
 * @returns Entry comparator.
 */
const sortComparator = function sortComparator(
  input: DeepReadonly<Input>,
  sortBy: SortKey,
): (left: DeepReadonly<Entry>, right: DeepReadonly<Entry>) => number {
  return (left: DeepReadonly<Entry>, right: DeepReadonly<Entry>): number => {
    if (input.extensionSort ?? false) {
      const extension: number = compareByExtension(left, right);
      if (extension !== ZERO) {
        return extension;
      }
    }
    return compareByKey(
      left,
      right,
      sortBy,
      input,
    );
  };
};

/**
 * Check whether sorting is requested.
 *
 * @param input - Tool input.
 * @param sortBy - Sort key.
 * @returns True when entries should be sorted.
 */
const needsSorting = function needsSorting(input: DeepReadonly<Input>, sortBy: SortKey): boolean {
  return sortBy !== 'none' || (input.versionSort ?? false) || (input.extensionSort ?? false);
};

/**
 * Sort entries by the requested key.
 *
 * @param entries - Listing entries.
 * @param input - Tool input.
 * @returns Sorted entries.
 */
export const sortEntries = (entries: DeepReadonly<Entry[]>, input: DeepReadonly<Input>): Entry[] => {
  const sortBy: SortKey = input.sortBy ?? 'name';
  const sorted: Entry[] = [...entries];
  if (needsSorting(input, sortBy)) {
    sorted.sort(sortComparator(input, sortBy));
  }
  if (input.reverse ?? false) {
    sorted.reverse();
  }
  if (input.groupDirectoriesFirst ?? false) {
    sorted.sort((left: DeepReadonly<Entry>, right: DeepReadonly<Entry>): number => {
      const leftDir: number = Number(left.stats.isDirectory());
      const rightDir: number = Number(right.stats.isDirectory());
      return rightDir - leftDir;
    });
  }
  return sorted;
};
