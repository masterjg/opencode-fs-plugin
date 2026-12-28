import { ONE } from '@/core/support/numbers/one.js';
import type { PgrepMatcher } from '@/tools/pgrep/pgrep-matcher.js';
import type { PgrepMatchOptions } from '@/tools/pgrep/pgrep-match-options.js';
import type { ProcessInfo } from '@/tools/shared/process/process-info.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Matches and orders processes for pgrep. */
export class PgrepProcessMatcher implements PgrepMatcher {
  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  public match(rows: readonly ProcessInfo[], options: Ro<PgrepMatchOptions>): ProcessInfo[] {
    const found: ProcessInfo[] = rows
      .filter((row: ProcessInfo): boolean => typeof options.uid === 'undefined' || row.uid === options.uid)
      .filter((row: ProcessInfo): boolean => options.regex.test(options.full ? row.command : row.comm));
    if (options.newest) {
      return found
        .sort((left: ProcessInfo, right: ProcessInfo): number => right.startTime - left.startTime)
        .slice(this.zero, this.one);
    }
    if (options.oldest) {
      return found
        .sort((left: ProcessInfo, right: ProcessInfo): number => left.startTime - right.startTime)
        .slice(this.zero, this.one);
    }
    return found;
  }
}
