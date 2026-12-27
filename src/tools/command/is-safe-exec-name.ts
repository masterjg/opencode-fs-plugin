import type { ExecNameValidator } from './exec-name-validator.js';

const EXEC_NAME: RegExp = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/u;

/** Bare executable name validator rejecting path and shell syntax. */
export class IsSafeExecName implements ExecNameValidator {
  private readonly pattern: RegExp = EXEC_NAME;

  public isSafe(value: string): boolean {
    return this.pattern.test(value);
  }
}
