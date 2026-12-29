import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { Values } from '@/core/support/numbers/values.js';

/** Parses ISO strings, `@epoch` seconds, or the current runtime time. */
export class InputParser {
  private readonly one: number = Digits.one;

  private readonly thousand: number = Values.thousand;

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
