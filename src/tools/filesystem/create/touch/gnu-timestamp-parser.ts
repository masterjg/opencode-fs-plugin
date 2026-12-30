import { FsError } from '@/core/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { TimeUnits } from '@/core/time-units.js';

const DAY_BEFORE_MONTH_START = 0;

const EPOCH_MILLISECONDS = 0;

const FIRST_CALENDAR_MONTH = 1;

const FIRST_DAY_OF_MONTH = 1;

const FIRST_HOUR_OF_DAY = 0;

const FIRST_MINUTE_OF_HOUR = 0;

const FIRST_SECOND_OF_MINUTE = 0;

const CENTURY_YEAR_SPAN: number = 100;

const LAST_VALID_SECOND: number = 60;

const MONTH_INDEX_OFFSET = 1;

const PREVIOUS_CENTURY_START_YEAR: number = 1900;

const CURRENT_CENTURY_START_YEAR: number = 2000;

const TWO_DIGIT_YEAR_PIVOT: number = 69;

const TIMESTAMP_PATTERN: RegExp = new RegExp(
  [
    '^(?:(?<century>\\d{2})(?<year>\\d{2})|(?<shortYear>\\d{2}))?',
    '(?<month>\\d{2})(?<day>\\d{2})(?<hour>\\d{2})(?<minute>\\d{2})',
    '(?:\\.(?<second>\\d{2}))?$',
  ].join(''),
  'u',
);

/**
 * Parses touch GNU timestamp spellings with calendar and time validation.
 */
export class GnuTimestampParser extends RuntimeService {
  private readonly regexGroups: NamedRegexGroups = new NamedRegexGroups();

  /**
   * Creates the gnu timestamp parser instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
  }

  /**
   * Handles the days in month operation.
   *
   * @param year The year input.
   * @param month The month input.
   * @returns The resulting value.
   */
  private static daysInMonth(year: number, month: number): number {
    const date = new Date(EPOCH_MILLISECONDS);
    date.setFullYear(
      year,
      month,
      DAY_BEFORE_MONTH_START,
    );
    return date.getDate();
  }

  /**
   * Handles the valid date operation.
   *
   * @param year The year input.
   * @param month The month input.
   * @param day The day input.
   * @returns The resulting value.
   */
  private static validDate(year: number, month: number, day: number): boolean {
    const monthValid: boolean = month >= FIRST_CALENDAR_MONTH && month <= TimeUnits.monthsPerYear;
    if (!monthValid) {
      return false;
    }
    return day >= FIRST_DAY_OF_MONTH && day <= GnuTimestampParser.daysInMonth(year, month);
  }

  /**
   * Handles the valid time operation.
   *
   * @param hour The hour input.
   * @param minute The minute input.
   * @param second The second input.
   * @returns The resulting value.
   */
  private static validTime(hour: number, minute: number, second: number): boolean {
    const hourValid: boolean = hour >= FIRST_HOUR_OF_DAY && hour < TimeUnits.hoursPerDay;
    const minuteValid: boolean = minute >= FIRST_MINUTE_OF_HOUR && minute < TimeUnits.minutesPerHour;
    const secondValid: boolean = second >= FIRST_SECOND_OF_MINUTE && second <= LAST_VALID_SECOND;
    return hourValid && minuteValid && secondValid;
  }

  /**
   * Parses the gnu timestamp.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public parse(value: string): Date {
    const match: RegExpExecArray | null = TIMESTAMP_PATTERN.exec(value);
    if (match === null) {
      throw new FsError(`Invalid timestamp: ${value}`, 'invalid');
    }
    const groups: Record<string, string> = this.regexGroups.match(match);
    return this.dateFromGnuGroups(groups, value);
  }

  /**
   * Handles the date from gnu groups operation.
   *
   * @param groups The groups input.
   * @param value The value input.
   * @returns The resulting value.
   */
  private dateFromGnuGroups(groups: Ro<Record<string, string>>, value: string): Date {
    const year: number = this.resolveYear(groups);
    const month: number = Number(groups.month);
    const day: number = Number(groups.day);
    const hour: number = Number(groups.hour);
    const minute: number = Number(groups.minute);
    const second: number = Number(groups.second ?? '0');
    const validDate: boolean = GnuTimestampParser.validDate(
      year,
      month,
      day,
    );
    const validTime: boolean = GnuTimestampParser.validTime(
      hour,
      minute,
      second,
    );
    if (!validDate || !validTime) {
      throw new FsError(`Invalid timestamp: ${value}`, 'invalid');
    }
    return new Date(
      year,
      month - MONTH_INDEX_OFFSET,
      day,
      hour,
      minute,
      second,
    );
  }

  /**
   * Resolves the year.
   *
   * @param groups The groups input.
   * @returns The resulting value.
   */
  private resolveYear(groups: Ro<Record<string, string>>): number {
    const century: string | undefined = groups.century;
    const twoDigitYear: string | undefined = groups.year ?? groups.shortYear;
    if (typeof century !== 'undefined' && typeof twoDigitYear !== 'undefined') {
      const base: number = Number(century) * CENTURY_YEAR_SPAN;
      return base + Number(twoDigitYear);
    }
    if (typeof twoDigitYear === 'undefined') {
      return new Date(this.runtime.now()).getFullYear();
    }
    return Number(twoDigitYear) >= TWO_DIGIT_YEAR_PIVOT
      ? PREVIOUS_CENTURY_START_YEAR + Number(twoDigitYear)
      : CURRENT_CENTURY_START_YEAR + Number(twoDigitYear);
  }
}
