import type { ProcessInfo } from '@/core/process/process-info.js';
import type { Input as PsInput } from '@/tools/system/ps/input.js';
import type { Ro } from '@/core/readonly/ro.js';

const SORT_RSS = 'rss';

const SORT_START = 'start';

/**
 * Clones and sorts process rows by pid, rss, or start time.
 */
export class EntrySorter {
  private readonly sortRss: string = SORT_RSS;

  private readonly sortStart: string = SORT_START;

  /**
   * Handles the sort operation.
   *
   * @param rows The rows input.
   * @param sortBy The sort by input.
   * @returns The resulting value.
   */
  public sort(
    rows: readonly ProcessInfo[],
    sortBy: NonNullable<PsInput['sortBy']>,
  ): ProcessInfo[] {
    const copied: ProcessInfo[] = rows.map((row: Ro<ProcessInfo>): ProcessInfo => ({ ...row }));
    return copied.sort((left: Ro<ProcessInfo>, right: Ro<ProcessInfo>): number => this.compare(
      left,
      right,
      sortBy,
    ));
  }

  /**
   * Compares the configured value.
   *
   * @param left The left input.
   * @param right The right input.
   * @param sortBy The sort by input.
   * @returns The resulting value.
   */
  private compare(left: Ro<ProcessInfo>, right: Ro<ProcessInfo>, sortBy: NonNullable<PsInput['sortBy']>): number {
    if (sortBy === this.sortRss) {
      return right.rssBytes - left.rssBytes;
    }
    if (sortBy === this.sortStart) {
      return left.startTime - right.startTime;
    }
    return left.pid - right.pid;
  }
}
