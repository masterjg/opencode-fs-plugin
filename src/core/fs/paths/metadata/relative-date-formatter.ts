import type { Ro } from '@/core/readonly/ro.js';
import { TimeUnits } from '@/core/time-units.js';

const DATE_PART_WIDTH: number = 2;

const HALF_YEAR_DAYS: number = 183;

const RECENT_WINDOW_MS: number = HALF_YEAR_DAYS * TimeUnits.millisecondsPerDay;

const MONTH_LOCALE = 'en-US';

const MONTH_FORMAT: Intl.DateTimeFormatOptions['month'] = 'short';

/**
 * Formats recent dates as time and older dates as year.
 */
export class RelativeDateFormatter {
  private readonly locale: string = MONTH_LOCALE;

  private readonly monthFormat: Intl.DateTimeFormatOptions['month'] = MONTH_FORMAT;

  private readonly padWidth: number = DATE_PART_WIDTH;

  private readonly recentWindow: number = RECENT_WINDOW_MS;

  /**
   * Formats the configured value.
   *
   * @param date The date input.
   * @param now The now input.
   * @returns The resulting value.
   */
  public format(date: Ro<Date>, now: Ro<Date> = new Date()): string {
    const month: string = date.toLocaleString(
      this.locale,
      { month: this.monthFormat },
    );
    const day: string = String(date.getDate()).padStart(this.padWidth, ' ');
    const recent: boolean = Math.abs(now.getTime() - date.getTime()) < this.recentWindow;
    const time: string = recent
      ? `${this.padded(date.getHours())}:${this.padded(date.getMinutes())}`
      : String(date.getFullYear());
    return `${month} ${day} ${recent ? time : ` ${time}`}`;
  }

  /**
   * Handles the padded operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private padded(value: number): string {
    return String(value).padStart(this.padWidth, '0');
  }
}
