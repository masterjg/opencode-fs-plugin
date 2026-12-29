import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';
import type { TouchInput } from './input.js';
import type { TouchTimes } from './times.js';
import { TWELVE } from '@/core/support/numbers/values/twelve.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const HUNDRED: number = 100;
const NUMBER_1900: number = 1900;
const NUMBER_2000: number = 2000;
const NUMBER_69: number = 69;
const HOURS_PER_DAY: number = 24;
const MINUTES_PER_HOUR: number = 60;
const LAST_VALID_SECOND: number = 60;
const TIMESTAMP_PATTERN: RegExp = new RegExp(
  [
    '^(?:(?<century>\\d{2})(?<year>\\d{2})|(?<shortYear>\\d{2}))?',
    '(?<month>\\d{2})(?<day>\\d{2})(?<hour>\\d{2})(?<minute>\\d{2})',
    '(?:\\.(?<second>\\d{2}))?$',
  ].join(''),
  'u',
);

/** Parses touch date and GNU timestamp spellings and references. */
export class TouchTimeParser extends RuntimeService {
  private readonly metadata: Ro<FileMetadataReader>;

  private readonly regexGroups: NamedRegexGroups = new NamedRegexGroups();

  public constructor(runtime: Ro<Runtime>, metadata: Ro<FileMetadataReader>) {
    super(runtime);
    this.metadata = metadata;
  }

  private static daysInMonth(year: number, month: number): number {
    const date = new Date(ZERO);
    date.setFullYear(
      year,
      month,
      ZERO,
    );
    return date.getDate();
  }

  private static parseDate(value: string): Date {
    if (value.startsWith('@')) {
      const seconds: number = Number(value.slice(ONE));
      if (!Number.isFinite(seconds)) {
        throw new FsError(`Invalid date: ${value}`, 'invalid');
      }
      return new Date(seconds * THOUSAND);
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
    const monthValid: boolean = month >= ONE && month <= TWELVE;
    if (!monthValid) {
      return false;
    }
    return day >= ONE && day <= TouchTimeParser.daysInMonth(year, month);
  }

  private static validTime(hour: number, minute: number, second: number): boolean {
    const hourValid: boolean = hour >= ZERO && hour < HOURS_PER_DAY;
    const minuteValid: boolean = minute >= ZERO && minute < MINUTES_PER_HOUR;
    const secondValid: boolean = second >= ZERO && second <= LAST_VALID_SECOND;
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
      return TouchTimeParser.single(TouchTimeParser.parseDate(input.date));
    }
    if (typeof input.timestamp !== 'undefined') {
      return TouchTimeParser.single(this.parseGnuTimestamp(input.timestamp));
    }
    return TouchTimeParser.single(new Date(this.runtime.now()));
  }

  private dateFromGnuGroups(groups: Ro<Record<string, string>>, value: string): Date {
    const year: number = this.resolveYear(groups);
    const month: number = Number(groups.month);
    const day: number = Number(groups.day);
    const hour: number = Number(groups.hour);
    const minute: number = Number(groups.minute);
    const second: number = Number(groups.second ?? '0');
    const validDate: boolean = TouchTimeParser.validDate(
      year,
      month,
      day,
    );
    const validTime: boolean = TouchTimeParser.validTime(
      hour,
      minute,
      second,
    );
    if (!validDate || !validTime) {
      throw new FsError(`Invalid timestamp: ${value}`, 'invalid');
    }
    return new Date(
      year,
      month - ONE,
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
      const base: number = Number(century) * HUNDRED;
      return base + Number(twoDigitYear);
    }
    if (typeof twoDigitYear === 'undefined') {
      return new Date(this.runtime.now()).getFullYear();
    }
    return Number(twoDigitYear) >= NUMBER_69
      ? NUMBER_1900 + Number(twoDigitYear)
      : NUMBER_2000 + Number(twoDigitYear);
  }
}
