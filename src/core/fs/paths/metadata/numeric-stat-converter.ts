
import { ZERO } from '../../../support/numbers/digits/zero.js';

/** Stat number converter using bigint-safe numeric coercion. */
export class NumericStatConverter {
  private readonly zero: number = ZERO;

  public toNumber(value: number | bigint): number {
    if (typeof value === 'bigint') {
      return Number(value);
    }
    return value + this.zero;
  }
}
