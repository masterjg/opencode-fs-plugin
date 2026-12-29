import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { MatchOptions as PgrepMatchOptions } from '@/tools/system/pgrep/match-options.js';
import type { ProcessInfo } from '@/core/process/process-info.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

/** Matches and orders processes for pgrep. */
export class ProcessMatcher {
  private readonly firstMatchIndex: number = SequenceIndexes.first;

  private readonly singleMatchCount: number = CollectionSizes.single;

  public match(rows: readonly ProcessInfo[], options: Ro<PgrepMatchOptions>): ProcessInfo[] {
    const found: ProcessInfo[] = rows
      .filter((row: ProcessInfo): boolean => typeof options.uid === 'undefined' || row.uid === options.uid)
      .filter((row: ProcessInfo): boolean => options.regex.test(options.full ? row.command : row.comm));
    if (options.newest) {
      return found
        .sort((left: ProcessInfo, right: ProcessInfo): number => right.startTime - left.startTime)
        .slice(this.firstMatchIndex, this.singleMatchCount);
    }
    if (options.oldest) {
      return found
        .sort((left: ProcessInfo, right: ProcessInfo): number => left.startTime - right.startTime)
        .slice(this.firstMatchIndex, this.singleMatchCount);
    }
    return found;
  }
}
