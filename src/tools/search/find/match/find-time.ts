import type { Input as FindInput } from '@/tools/search/find/input.js';
import type { Patterns as FindPatterns } from '@/tools/search/find/patterns.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SignedNumberMatcher } from '@/tools/search/find/expressions/signed-number-matcher.js';
import type { Stats } from 'node:fs';
import { TimeUnits } from '@/core/time-units.js';

type TimeFieldKey = 'atimeMs' | 'birthtimeMs' | 'ctimeMs' | 'mtimeMs';

const TIME_FIELDS: ReadonlyMap<string, TimeFieldKey> = new Map<string, TimeFieldKey>([
  ['a', 'atimeMs'],
  ['B', 'birthtimeMs'],
  ['c', 'ctimeMs'],
  ['m', 'mtimeMs'],
]);

/** Evaluates find age windows, `-newer` references, and time-field values. */
export class FindTime {
  private readonly clock: () => number;

  private readonly matcher: SignedNumberMatcher = new SignedNumberMatcher();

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
      TimeUnits.millisecondsPerDay,
    );

    const minutes: boolean = this.windowMatches(
      elapsed,
      input.mmin,
      TimeUnits.millisecondsPerMinute,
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
