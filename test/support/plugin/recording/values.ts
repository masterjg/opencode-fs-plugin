
/**
 * Recording container for captured callback arguments.
 */
export class Values {
  public readonly values: unknown[] = [];

  /**
   * Adds the configured value.
   *
   * @param value The value input.
   */
  public add(value: unknown): void {
    this.values.push(value);
  }
}
