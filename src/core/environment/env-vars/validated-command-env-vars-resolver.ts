import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';

const DEFAULT_LABEL = 'commandEnvVars';

const MANAGED_NAMES: ReadonlySet<string> = new Set(['PATH', 'TMPDIR']);

const NUL_BYTE = '\0';

/**
 * Command environment resolver enforcing names, managed keys, and string values.
 */
export class ValidatedCommandEnvVarsResolver {
  private readonly defaultLabel: string = DEFAULT_LABEL;

  private readonly managedNames: ReadonlySet<string> = MANAGED_NAMES;

  private readonly nameValidator: Ro<ShellEnvNameValidator>;

  private readonly nulByte: string = NUL_BYTE;

  /**
   * Creates the validated command env vars resolver instance.
   *
   * @param nameValidator The name validator input.
   */
  public constructor(nameValidator: Ro<ShellEnvNameValidator>) {
    this.nameValidator = nameValidator;
  }

  /**
   * Asserts the map.
   *
   * @param raw The raw input.
   * @param label The label input.
   * @returns The resulting value.
   */
  private static assertMap(raw: unknown, label: string): Record<string, unknown> {
    if (!ValidatedCommandEnvVarsResolver.isRecord(raw)) {
      throw new FsError(
        `${label} must be an object mapping environment variable names to string values.`,
        'invalid',
      );
    }
    return raw;
  }

  /**
   * Checks the record condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  /**
   * Resolves the configured value.
   *
   * @param raw The raw input.
   * @param label The label input.
   * @returns The resulting value.
   */
  public resolve(raw: unknown, label: string = this.defaultLabel): Readonly<Record<string, string>> {
    if (typeof raw === 'undefined') {
      return {};
    }
    const source: Record<string, unknown> = ValidatedCommandEnvVarsResolver.assertMap(raw, label);
    const entries: [string, string][] = Object.entries(source).map(
      ([name, value]: readonly [string, unknown]): [string, string] => [name, this.entryValue(
        name,
        value,
        label,
      )],
    );
    return Object.fromEntries(entries);
  }

  /**
   * Handles the entry value operation.
   *
   * @param name The name input.
   * @param value The value input.
   * @param label The label input.
   * @returns The resulting value.
   */
  private entryValue(name: string, value: unknown, label: string): string {
    if (!this.nameValidator.isValid(name)) {
      throw new FsError(`${label} contains an invalid environment variable name.`, 'invalid');
    }
    if (this.managedNames.has(name)) {
      throw new FsError(`${label} cannot set ${name}; the plugin manages it.`, 'invalid');
    }
    if (typeof value !== 'string') {
      throw new FsError(`${label}.${name} must be a string.`, 'invalid');
    }
    if (value.includes(this.nulByte)) {
      throw new FsError(`${label}.${name} must not contain NUL bytes.`, 'invalid');
    }
    return value;
  }
}
