import type { FindInput } from './find-input.js';
import type { FindPatterns } from './find-patterns.js';
import type { FindTimeMatching } from './find-time-matching.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SignedNumberMatcher } from './signed-number-matcher.js';
import type { SignedNumberMatching } from './signed-number-matching.js';
import { SIXTY } from '@/core/support/numbers/sixty.js';
import type { Stats } from 'node:fs';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { TWENTY_FOUR } from '@/core/support/numbers/twenty-four.js';

const MILLIS_PER_MINUTE: number = SIXTY * THOUSAND;
const MILLIS_PER_DAY: number = TWENTY_FOUR * SIXTY * MILLIS_PER_MINUTE;

type TimeFieldKey = 'atimeMs' | 'birthtimeMs' | 'ctimeMs' | 'mtimeMs';

const TIME_FIELDS: ReadonlyMap<string, TimeFieldKey> = new Map<string, TimeFieldKey>([
  ['a', 'atimeMs'],
  ['B', 'birthtimeMs'],
  ['c', 'ctimeMs'],
  ['m', 'mtimeMs'],
]);

/** Evaluates find age windows, `-newer` references, and time-field values. */
export class MatchFindTime implements FindTimeMatching {
  private readonly clock: () => number;

  private readonly matcher: SignedNumberMatching = new SignedNumberMatcher();

  private readonly millisPerDay: number = MILLIS_PER_DAY;

  private readonly millisPerMinute: number = MILLIS_PER_MINUTE;

  private readonly timeFields: ReadonlyMap<string, TimeFieldKey> = TIME_FIELDS;

  /** Creates a time matcher using the supplied clock. */
  public constructor(clock: () => number) {
    this.clock = clock;
  }

  /** Matches mtime and mmin age expressions. */
  public matchesAge(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    const elapsed: number = this.clock() - stats.mtimeMs;
    const days: boolean = this.windowMatches(
      elapsed,
      input.mtime,
      this.millisPerDay,
    );
    const minutes: boolean = this.windowMatches(
      elapsed,
      input.mmin,
      this.millisPerMinute,
    );
    return days && minutes;
  }

  /** Matches `-newer` and `-newerXY` reference timestamps. */
  public newerMatches(stats: Ro<Stats>, patterns: Ro<FindPatterns>): boolean {
    if (typeof patterns.newer !== 'undefined' && stats.mtimeMs <= patterns.newer) {
      return false;
    }
    const { newerXY } = patterns;
    if (typeof newerXY !== 'undefined' && this.timeValue(stats, newerXY.xLetter) <= newerXY.value) {
      return false;
    }
    return true;
  }

  /** Reads one numeric stat time field by its GNU letter. */
  public timeValue(stats: Ro<Stats>, field: string): number {
    const key: TimeFieldKey = this.timeFields.get(field) ?? 'mtimeMs';
    return stats[key];
  }

  /** Matches one optional age window expression in whole units. */
  private windowMatches(
    elapsed: number,
    expression: string | undefined,
    unit: number,
  ): boolean {
    if (typeof expression === 'undefined') {
      return true;
    }
    return this.matcher.matches(
      elapsed / unit,
      expression,
      true,
    );
  }
}
