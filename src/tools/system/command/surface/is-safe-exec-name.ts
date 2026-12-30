
const EXEC_NAME: RegExp = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/u;

/**
 * Bare executable name validator rejecting path and shell syntax.
 */
export class IsSafeExecName {
  private readonly pattern: RegExp = EXEC_NAME;

  /**
   * Checks the safe condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public isSafe(value: string): boolean {
    return this.pattern.test(value);
  }
}
