import type { DateOptions } from './date-options.js';
import type { DateValueFormatter } from './date-value-formatter.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIXTY } from '@/core/support/numbers/sixty.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DATE_FORMAT = 'date';
const PAD_WIDTH = TWO;
const RFC_FORMAT = 'rfc';
const UNIX_FORMAT = 'unix';

/** Formats a Date using the selected output style and timezone. */
export class DateTextFormatter implements DateValueFormatter {
  private readonly offsetFor: (date: Ro<Date>) => number;

  public constructor(offsetFor: (date: Ro<Date>) => number = (date: Ro<Date>): number => date.getTimezoneOffset()) {
    this.offsetFor = offsetFor;
  }

  private static padded(value: number): string {
    return String(value).padStart(PAD_WIDTH, '0');
  }

  public format(date: Ro<Date>, options: Ro<DateOptions>): string {
    if (options.format === UNIX_FORMAT) {
      return `${String(Math.floor(date.getTime() / THOUSAND))}\n`;
    }
    if (options.format === RFC_FORMAT) {
      return `${date.toUTCString()}\n`;
    }
    return this.zonedText(date, options);
  }

  private localIso(date: Ro<Date>): string {
    const offset: number = -this.offsetFor(date);
    const sign: '-' | '+' = offset >= ZERO ? '+' : '-';
    const hours: string = DateTextFormatter.padded(Math.floor(Math.abs(offset) / SIXTY));
    const minutes: string = DateTextFormatter.padded(Math.abs(offset) % SIXTY);
    const year: string = String(date.getFullYear());
    const month: string = DateTextFormatter.padded(date.getMonth() + ONE);
    const day: string = DateTextFormatter.padded(date.getDate());
    const hoursText: string = DateTextFormatter.padded(date.getHours());
    const minutesText: string = DateTextFormatter.padded(date.getMinutes());
    const secondsText: string = DateTextFormatter.padded(date.getSeconds());
    const time: string = `${hoursText}:${minutesText}:${secondsText}`;
    return `${year}-${month}-${day}T${time}${sign}${hours}:${minutes}`;
  }

  private zonedText(date: Ro<Date>, options: Ro<DateOptions>): string {
    if (options.format === DATE_FORMAT) {
      return `${options.utc ? date.toUTCString() : date.toString()}\n`;
    }
    return `${options.utc ? date.toISOString() : this.localIso(date)}\n`;
  }
}
