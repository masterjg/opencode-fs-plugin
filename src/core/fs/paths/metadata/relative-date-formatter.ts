import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '../../../support/readonly/ro.js';
import { Values } from '@/core/support/numbers/values.js';

const RECENT_WINDOW_MS: number = Values.oneHundredEightyThree
  * Values.twentyFour
  * Values.sixty
  * Values.sixty
  * Values.thousand;
const MONTH_LOCALE = 'en-US';
const MONTH_FORMAT: Intl.DateTimeFormatOptions['month'] = 'short';

/** Formats recent dates as time and older dates as year. */
export class RelativeDateFormatter {
  private readonly locale: string = MONTH_LOCALE;

  private readonly monthFormat: Intl.DateTimeFormatOptions['month'] = MONTH_FORMAT;

  private readonly padWidth: number = Digits.two;

  private readonly recentWindow: number = RECENT_WINDOW_MS;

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

  private padded(value: number): string {
    return String(value).padStart(this.padWidth, '0');
  }
}
