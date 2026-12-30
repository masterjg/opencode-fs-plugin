import { FsError } from '@/core/errors/fs-error.js';
import { TimeUnits } from '@/core/time-units.js';

const EPOCH_PREFIX_LENGTH = 1;

/**
 * Parses ISO strings, `@epoch` seconds, or the current runtime time.
 */
export class InputParser {
  private readonly epochPrefixLength: number = EPOCH_PREFIX_LENGTH;

  private readonly millisecondsPerSecond: number = TimeUnits.millisecondsPerSecond;

  /**
   * Parses the configured value.
   *
   * @param value The value input. Supplied by the caller.
   * @param now The now input. Supplied by the caller.
   * @returns The resulting value.
   */
  public parse(value: string | undefined, now: number): Date {
    if (typeof value === 'undefined') {
      return new Date(now);
    }
    const date: Date = value.startsWith('@')
      ? new Date(Number(value.slice(this.epochPrefixLength)) * this.millisecondsPerSecond)
      : new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new FsError(`Invalid date: "${value}".`, 'invalid');
    }
    return date;
  }
}
