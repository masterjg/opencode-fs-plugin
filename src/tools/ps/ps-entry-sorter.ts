import type { ProcessInfo } from '@/tools/shared/process/process-info.js';
import type { PsInput } from '@/tools/ps/ps-input.js';
import type { PsRowSorter } from '@/tools/ps/ps-row-sorter.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const SORT_RSS = 'rss';
const SORT_START = 'start';

/** Clones and sorts process rows by pid, rss, or start time. */
export class PsEntrySorter implements PsRowSorter {
  private readonly sortRss: string = SORT_RSS;

  private readonly sortStart: string = SORT_START;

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
