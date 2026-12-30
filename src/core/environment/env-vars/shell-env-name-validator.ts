
const ENV_NAME: RegExp = /^[A-Za-z_][A-Za-z0-9_]*$/u;

/**
 * Shell-compatible environment variable name validator.
 */
export class ShellEnvNameValidator {
  private readonly pattern: RegExp = ENV_NAME;

  /**
   * Checks the valid condition.
   *
   * @param name The name input.
   * @returns The resulting value.
   */
  public isValid(name: string): boolean {
    return this.pattern.test(name);
  }
}
