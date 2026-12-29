import { Digits } from '@/core/support/numbers/digits.js';
import type { Options as LsOptions } from './options.js';
import { RelativeDateFormatter } from '@/core/fs/paths/metadata/relative-date-formatter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { Values } from '@/core/support/numbers/values.js';

const ISO_TIME_START = Values.ten + Digits.one;
const ISO_MILLIS_END = ISO_TIME_START + Values.twelve;

/** Formats ls long-listing timestamps using the selected GNU time style. */
export class TimeFormatter {
  private readonly relative: RelativeDateFormatter = new RelativeDateFormatter();

  /** Formats one timestamp using the active ls time style. */
  public format(date: Ro<Date>, options: Ro<LsOptions>): string {
    const iso: string = date.toISOString();
    if ((options.fullTime ?? false) || options.timeStyle === 'full-iso') {
      return `${iso.slice(Digits.zero, Values.ten)} ${iso.slice(ISO_TIME_START, ISO_MILLIS_END)}000000 +0000`;
    }
    if (options.timeStyle === 'long-iso') {
      return iso.slice(Digits.zero, Values.sixteen).replace('T', ' ');
    }
    if (options.timeStyle === 'iso') {
      return `${iso.slice(Digits.five, Values.ten)} ${iso.slice(ISO_TIME_START, Values.sixteen)}`;
    }
    return this.relative.format(date);
  }
}
