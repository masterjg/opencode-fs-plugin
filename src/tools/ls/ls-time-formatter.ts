import type { DateFormatter } from '@/core/fs/paths/date-formatter.js';
import { FIVE } from '@/core/support/numbers/five.js';
import type { LsOptions } from './ls-options.js';
import { ONE } from '@/core/support/numbers/one.js';
import { RelativeDateFormatter } from '@/core/fs/paths/relative-date-formatter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { TWELVE } from '@/core/support/numbers/twelve.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const ISO_TIME_START = TEN + ONE;
const ISO_MILLIS_END = ISO_TIME_START + TWELVE;

/** Formats ls long-listing timestamps using the selected GNU time style. */
export class LsTimeFormatter {
  private readonly relative: DateFormatter = new RelativeDateFormatter();

  /** Formats one timestamp using the active ls time style. */
  public format(date: Ro<Date>, options: Ro<LsOptions>): string {
    const iso: string = date.toISOString();
    if ((options.fullTime ?? false) || options.timeStyle === 'full-iso') {
      return `${iso.slice(ZERO, TEN)} ${iso.slice(ISO_TIME_START, ISO_MILLIS_END)}000000 +0000`;
    }
    if (options.timeStyle === 'long-iso') {
      return iso.slice(ZERO, SIXTEEN).replace('T', ' ');
    }
    if (options.timeStyle === 'iso') {
      return `${iso.slice(FIVE, TEN)} ${iso.slice(ISO_TIME_START, SIXTEEN)}`;
    }
    return this.relative.format(date);
  }
}
