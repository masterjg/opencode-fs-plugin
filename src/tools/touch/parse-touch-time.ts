import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import type { TouchInput } from './touch-input.js';
import type { TouchTimeResolver } from './touch-time-resolver.js';
import type { TouchTimes } from './touch-times.js';

const HUNDRED: number = 100;
const NUMBER_1900: number = 1900;
const NUMBER_2000: number = 2000;
const NUMBER_69: number = 69;
const TIMESTAMP_PATTERN: RegExp = new RegExp(
  [
    '^(?:(?<century>\\d{2})(?<year>\\d{2})|(?<shortYear>\\d{2}))?',
    '(?<month>\\d{2})(?<day>\\d{2})(?<hour>\\d{2})(?<minute>\\d{2})',
    '(?:\\.(?<second>\\d{2}))?$',
  ].join(''),
  'u',
);

/** Parses touch date and GNU timestamp spellings and references. */
export class TouchTimeParser extends RuntimeService implements TouchTimeResolver {
  private readonly metadata: Ro<FileMetadataReader>;

  private readonly regexGroups: NamedRegexGroups = new NamedRegexGroups();

  public constructor(runtime: Ro<Runtime>, metadata: Ro<FileMetadataReader>) {
    super(runtime);
    this.metadata = metadata;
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

  private parseGnuTimestamp(value: string): Date {
    const match: RegExpExecArray | null = TIMESTAMP_PATTERN.exec(value);
    if (match === null) {
      throw new FsError(`Invalid timestamp: ${value}`, 'invalid');
    }
    const groups: Record<string, string> = this.regexGroups.match(match);
    const year: number = this.resolveYear(groups);
    return new Date(
      year,
      Number(groups.month) - ONE,
      Number(groups.day),
      Number(groups.hour),
      Number(groups.minute),
      Number(groups.second ?? '0'),
    );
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
