const NO_NUMERIC_OFFSET: number = 0;

/**
 * Stat number converter using bigint-safe numeric coercion.
 */
export class NumericStatConverter {
  private readonly numericOffset: number = NO_NUMERIC_OFFSET;

  /**
   * Handles the to number operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public toNumber(value: number | bigint): number {
    if (typeof value === 'bigint') {
      return Number(value);
    }
    return value + this.numericOffset;
  }
}
