import type { DateFormatter } from './date-formatter.js';
import { ONE_HUNDRED_EIGHTY_THREE } from '../../support/numbers/one-hundred-eighty-three.js';
import type { Ro } from '../../support/readonly/ro.js';
import { SIXTY } from '../../support/numbers/sixty.js';
import { THOUSAND } from '../../support/numbers/thousand.js';
import { TWENTY_FOUR } from '../../support/numbers/twenty-four.js';
import { TWO } from '../../support/numbers/two.js';

const RECENT_WINDOW_MS: number = ONE_HUNDRED_EIGHTY_THREE
  * TWENTY_FOUR
  * SIXTY
  * SIXTY
  * THOUSAND;
const MONTH_LOCALE = 'en-US';
const MONTH_FORMAT: Intl.DateTimeFormatOptions['month'] = 'short';

/** Formats recent dates as time and older dates as year. */
export class RelativeDateFormatter implements DateFormatter {
  private readonly locale: string = MONTH_LOCALE;

  private readonly monthFormat: Intl.DateTimeFormatOptions['month'] = MONTH_FORMAT;

  private readonly padWidth: number = TWO;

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
