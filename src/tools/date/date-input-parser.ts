import type { DateValueParser } from './date-value-parser.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';

/** Parses ISO strings, `@epoch` seconds, or the current runtime time. */
export class DateInputParser implements DateValueParser {
  private readonly one: number = ONE;

  private readonly thousand: number = THOUSAND;

  public parse(value: string | undefined, now: number): Date {
    if (typeof value === 'undefined') {
      return new Date(now);
    }
    const date: Date = value.startsWith('@')
      ? new Date(Number(value.slice(this.one)) * this.thousand)
      : new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new FsError(`Invalid date: "${value}".`, 'invalid');
    }
    return date;
  }
}
