import type { EnvNameValidator } from './env-name-validator.js';

const ENV_NAME: RegExp = /^[A-Za-z_][A-Za-z0-9_]*$/u;

/** Shell-compatible environment variable name validator. */
export class ShellEnvNameValidator implements EnvNameValidator {
  private readonly pattern: RegExp = ENV_NAME;

  public isValid(name: string): boolean {
    return this.pattern.test(name);
  }
}
