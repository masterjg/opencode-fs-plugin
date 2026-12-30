import type { Options as DateOptions } from '@/tools/system/date/options.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { TimeUnits } from '@/core/time-units.js';

const DATE_FORMAT = 'date';

const PAD_WIDTH = 2;

const RFC_FORMAT = 'rfc';

const UNIX_FORMAT = 'unix';

const ZERO_OFFSET_MINUTES = 0;

/**
 * Formats a Date using the selected output style and timezone.
 */
export class TextFormatter {
  private readonly offsetFor: (date: Ro<Date>) => number;

  /**
   * Creates the text formatter instance.
   *
   * @param offsetFor The offset for input.
   */
  public constructor(offsetFor: (date: Ro<Date>) => number = (date: Ro<Date>): number => date.getTimezoneOffset()) {
    this.offsetFor = offsetFor;
  }

  /**
   * Handles the padded operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static padded(value: number): string {
    return String(value).padStart(PAD_WIDTH, '0');
  }

  /**
   * Formats the configured value.
   *
   * @param date The date input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public format(date: Ro<Date>, options: Ro<DateOptions>): string {
    if (options.format === UNIX_FORMAT) {
      return `${String(Math.floor(date.getTime() / TimeUnits.millisecondsPerSecond))}\n`;
    }
    if (options.format === RFC_FORMAT) {
      return `${date.toUTCString()}\n`;
    }
    return this.zonedText(date, options);
  }

  /**
   * Handles the local iso operation.
   *
   * @param date The date input.
   * @returns The resulting value.
   */
  private localIso(date: Ro<Date>): string {
    const offset: number = -this.offsetFor(date);
    const sign: '-' | '+' = offset >= ZERO_OFFSET_MINUTES ? '+' : '-';
    const hours: string = TextFormatter.padded(Math.floor(Math.abs(offset) / TimeUnits.secondsPerMinute));
    const minutes: string = TextFormatter.padded(Math.abs(offset) % TimeUnits.secondsPerMinute);
    const year: string = String(date.getFullYear());
    const month: string = TextFormatter.padded(date.getMonth() + SequenceIndexes.next);
    const day: string = TextFormatter.padded(date.getDate());
    const hoursText: string = TextFormatter.padded(date.getHours());
    const minutesText: string = TextFormatter.padded(date.getMinutes());
    const secondsText: string = TextFormatter.padded(date.getSeconds());
    const time: string = `${hoursText}:${minutesText}:${secondsText}`;
    return `${year}-${month}-${day}T${time}${sign}${hours}:${minutes}`;
  }

  /**
   * Handles the zoned text operation.
   *
   * @param date The date input.
   * @param options The options input.
   * @returns The resulting value.
   */
  private zonedText(date: Ro<Date>, options: Ro<DateOptions>): string {
    if (options.format === DATE_FORMAT) {
      return `${options.utc ? date.toUTCString() : date.toString()}\n`;
    }
    return `${options.utc ? date.toISOString() : this.localIso(date)}\n`;
  }
}
