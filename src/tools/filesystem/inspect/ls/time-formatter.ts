import type { Options as LsOptions } from '@/tools/filesystem/inspect/ls/options.js';
import { RelativeDateFormatter } from '@/core/fs/paths/metadata/relative-date-formatter.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const ISO_DATE_LENGTH = 10;

const ISO_MINUTE_LENGTH = 16;

const ISO_MILLIS_END = 23;

const ISO_SHORT_TIME_START = 5;

const ISO_TIME_START = 11;

/**
 * Formats ls long-listing timestamps using the selected GNU time style.
 */
export class TimeFormatter {
  private readonly relative: RelativeDateFormatter = new RelativeDateFormatter();

  /**
   * Formats one timestamp using the active ls time style.
   *
   * @param date The date input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public format(date: Ro<Date>, options: Ro<LsOptions>): string {
    const iso: string = date.toISOString();
    if ((options.fullTime ?? false) || options.timeStyle === 'full-iso') {
      const datePart: string = iso.slice(SequenceIndexes.first, ISO_DATE_LENGTH);
      const timePart: string = iso.slice(ISO_TIME_START, ISO_MILLIS_END);
      return `${datePart} ${timePart}000000 +0000`;
    }
    if (options.timeStyle === 'long-iso') {
      return iso.slice(SequenceIndexes.first, ISO_MINUTE_LENGTH).replace('T', ' ');
    }
    if (options.timeStyle === 'iso') {
      return `${iso.slice(ISO_SHORT_TIME_START, ISO_DATE_LENGTH)} ${iso.slice(ISO_TIME_START, ISO_MINUTE_LENGTH)}`;
    }
    return this.relative.format(date);
  }
}
