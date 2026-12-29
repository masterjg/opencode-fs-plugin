import * as path from 'node:path';
import { CompareSortValues } from '@/tools/text/transform/sort/compare-sort-values.js';
import type { LsEntry } from './entry.js';
import type { LsOptions } from '../options.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

type LsSortKey = NonNullable<LsOptions['sortBy']>;

/** Sorts ls entries by the selected key with reverse, extension, version, and directory grouping. */
export class LsEntrySorter {
  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  private readonly version: CompareSortValues = new CompareSortValues();

  /** Compares entries by file extension. */
  private static compareByExtension(left: Ro<LsEntry>, right: Ro<LsEntry>): number {
    return path.extname(left.name).localeCompare(path.extname(right.name));
  }

  /** Ranks directories before files for grouping. */
  private static directoryRank(left: Ro<LsEntry>, right: Ro<LsEntry>): number {
    return Number(right.stats.isDirectory()) - Number(left.stats.isDirectory());
  }

  /** Reports whether any ordering flag requires sorting. */
  private static needsSorting(options: Ro<LsOptions>, sortBy: LsSortKey): boolean {
    return sortBy !== 'none' || (options.versionSort ?? false) || (options.extensionSort ?? false);
  }

  /** Returns entries sorted according to the active ls ordering flags. */
  public sort(entries: readonly Ro<LsEntry>[], options: Ro<LsOptions>): LsEntry[] {
    const sortBy: LsSortKey = options.sortBy ?? 'name';
    const sorted: LsEntry[] = [...entries];
    if (LsEntrySorter.needsSorting(options, sortBy)) {
      sorted.sort(this.sortComparator(options, sortBy));
    }
    if (options.reverse ?? false) {
      sorted.reverse();
    }
    if (options.groupDirectoriesFirst ?? false) {
      sorted.sort((left: Ro<LsEntry>, right: Ro<LsEntry>): number => LsEntrySorter.directoryRank(left, right));
    }
    return sorted;
  }

  /** Compares entries by version, size, time, or name key. */
  private compareByKey(
    left: Ro<LsEntry>,
    right: Ro<LsEntry>,
    sortBy: LsSortKey,
    options: Ro<LsOptions>,
  ): number {
    if (options.versionSort ?? false) {
      return this.version.versionCompare(left.name, right.name);
    }
    if (sortBy === 'size') {
      return this.numbers.toNumber(left.stats.size) - this.numbers.toNumber(right.stats.size);
    }
    if (sortBy === 'time') {
      return this.numbers.toNumber(left.stats.mtimeMs) - this.numbers.toNumber(right.stats.mtimeMs);
    }
    return left.name.localeCompare(right.name);
  }

  /** Builds the extension-aware sort comparator. */
  private sortComparator(
    options: Ro<LsOptions>,
    sortBy: LsSortKey,
  ): (left: Ro<LsEntry>, right: Ro<LsEntry>) => number {
    return (left: Ro<LsEntry>, right: Ro<LsEntry>): number => {
      if (options.extensionSort ?? false) {
        const extension: number = LsEntrySorter.compareByExtension(left, right);
        if (extension !== ZERO) {
          return extension;
        }
      }
      return this.compareByKey(
        left,
        right,
        sortBy,
        options,
      );
    };
  }
}
