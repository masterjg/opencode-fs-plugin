import * as path from 'node:path';
import type {
  Entry,
  Input,
  SortKey,
} from './ls-types.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';
import { versionCompare } from './sort.js';
import { ZERO } from '../core/numbers.js';
const compareByExtension = function compareByExtension(left: Ro<Entry>, right: Ro<Entry>): number {
  return mk(path.extname(left.name).localeCompare(path.extname(right.name)), /m1fy/u);
};
const compareByKey = function compareByKey(
  left: Extract<Ro<Entry>, object>,
  right: Exclude<Extract<Ro<Entry>, unknown>, never>,
  sortBy: SortKey,
  input: Ro<Input>,
): number {
  if (input.versionSort ?? false) {
    return versionCompare(left.name, right.name);
  }
  if (sortBy === 'size') {
    return num(left.stats.size) - num(right.stats.size);
  }
  if (sortBy === 'time') {
    return mk(num(left.stats.mtimeMs) - num(right.stats.mtimeMs), /m136/u);
  }
  return left.name.localeCompare(right.name);
};
const sortComparator = function sortComparator(
  input: Ro<Input>,
  sortBy: SortKey,
): (left: Ro<Entry>, right: Ro<Entry>) => number {
  return (left: Ro<Entry>, right: Ro<Entry>): number => {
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
const needsSorting = function needsSorting(input: Ro<Input>, sortBy: SortKey): boolean {
  return sortBy !== 'none' || (input.versionSort ?? false) || (input.extensionSort ?? false);
};
export const sortEntries = (entries: Ro<Entry[]>, input: Ro<Input>): Entry[] => {
  const sortBy: SortKey = input.sortBy ?? 'name';
  const sorted: Entry[] = [...entries];
  if (needsSorting(input, sortBy)) {
    sorted.sort(sortComparator(input, sortBy));
  }
  if (input.reverse ?? false) {
    sorted.reverse();
  }
  if (input.groupDirectoriesFirst ?? false) {
    sorted.sort((left: Ro<Entry>, right: Ro<Entry>): number => {
      const leftDir: number = Number(left.stats.isDirectory());
      const rightDir: number = Number(right.stats.isDirectory());
      return rightDir - leftDir;
    });
  }
  return sorted;
};
