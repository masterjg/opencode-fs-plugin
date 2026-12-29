import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { TimeUnits } from '@/core/time-units.js';
import type { Input as TouchInput } from '@/tools/filesystem/create/touch/input.js';
import type { Times as TouchTimes } from '@/tools/filesystem/create/touch/times.js';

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

/** Parses touch date and GNU timestamp spellings and references. */
export class TimeParser extends RuntimeService {
  private readonly metadata: Ro<FileMetadataReader>;

  private readonly regexGroups: NamedRegexGroups = new NamedRegexGroups();

  public constructor(runtime: Ro<Runtime>, metadata: Ro<FileMetadataReader>) {
    super(runtime);
    this.metadata = metadata;
  }

  private static daysInMonth(year: number, month: number): number {
    const date = new Date(EPOCH_MILLISECONDS);
    date.setFullYear(
      year,
      month,
      DAY_BEFORE_MONTH_START,
    );
    return date.getDate();
  }

  private static parseDate(value: string): Date {
    if (value.startsWith('@')) {
      const seconds: number = Number(value.slice(SequenceIndexes.next));
      if (!Number.isFinite(seconds)) {
        throw new FsError(`Invalid date: ${value}`, 'invalid');
      }
      return new Date(seconds * TimeUnits.millisecondsPerSecond);
    }
    const parsed: number = Date.parse(value);
    if (Number.isNaN(parsed)) {
      throw new FsError(`Invalid date: ${value}`, 'invalid');
    }
    return new Date(parsed);
  }

  private static single(date: Ro<Date>): TouchTimes {
    return {
      atime: date,
      mtime: date,
    };
  }

  private static validDate(year: number, month: number, day: number): boolean {
    const monthValid: boolean = month >= FIRST_CALENDAR_MONTH && month <= TimeUnits.monthsPerYear;
    if (!monthValid) {
      return false;
    }
    return day >= FIRST_DAY_OF_MONTH && day <= TimeParser.daysInMonth(year, month);
  }

  private static validTime(hour: number, minute: number, second: number): boolean {
    const hourValid: boolean = hour >= FIRST_HOUR_OF_DAY && hour < TimeUnits.hoursPerDay;

    const minuteValid: boolean = minute >= FIRST_MINUTE_OF_HOUR && minute < TimeUnits.minutesPerHour;

    const secondValid: boolean = second >= FIRST_SECOND_OF_MINUTE && second <= LAST_VALID_SECOND;
    return hourValid && minuteValid && secondValid;
  }

  public async resolve(ctx: Ro<RunContext>, input: Ro<TouchInput>): Promise<TouchTimes> {
    if (typeof input.reference !== 'undefined') {
      const stats = await this.metadata.referenceStats(
        ctx.sandbox,
        ctx.permission,
        input.reference,
      );
      return {
        atime: stats.atime,
        mtime: stats.mtime,
      };
    }
    if (typeof input.date !== 'undefined') {
      return TimeParser.single(TimeParser.parseDate(input.date));
    }
    if (typeof input.timestamp !== 'undefined') {
      return TimeParser.single(this.parseGnuTimestamp(input.timestamp));
    }
    return TimeParser.single(new Date(this.runtime.now()));
  }

  private dateFromGnuGroups(groups: Ro<Record<string, string>>, value: string): Date {
    const year: number = this.resolveYear(groups);

    const month: number = Number(groups.month);

    const day: number = Number(groups.day);

    const hour: number = Number(groups.hour);

    const minute: number = Number(groups.minute);

    const second: number = Number(groups.second ?? '0');

    const validDate: boolean = TimeParser.validDate(
      year,
      month,
      day,
    );

    const validTime: boolean = TimeParser.validTime(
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

  private parseGnuTimestamp(value: string): Date {
    const match: RegExpExecArray | null = TIMESTAMP_PATTERN.exec(value);
    if (match === null) {
      throw new FsError(`Invalid timestamp: ${value}`, 'invalid');
    }
    const groups: Record<string, string> = this.regexGroups.match(match);
    return this.dateFromGnuGroups(groups, value);
  }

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
