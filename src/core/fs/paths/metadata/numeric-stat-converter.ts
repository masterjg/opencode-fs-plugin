const NO_NUMERIC_OFFSET: number = 0;

/** Stat number converter using bigint-safe numeric coercion. */
export class NumericStatConverter {
  private readonly numericOffset: number = NO_NUMERIC_OFFSET;

  public toNumber(value: number | bigint): number {
    if (typeof value === 'bigint') {
      return Number(value);
    }
    return value + this.numericOffset;
  }
}
