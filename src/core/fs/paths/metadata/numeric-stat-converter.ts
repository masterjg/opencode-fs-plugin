import { Digits } from '@/core/support/numbers/digits.js';

/** Stat number converter using bigint-safe numeric coercion. */
export class NumericStatConverter {
  private readonly zero: number = Digits.zero;

  public toNumber(value: number | bigint): number {
    if (typeof value === 'bigint') {
      return Number(value);
    }
    return value + this.zero;
  }
}
