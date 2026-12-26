import type { CommandEnvVarsResolver } from './command-env-vars-resolver.js';
import type { EnvNameValidator } from './env-name-validator.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { Ro } from '../../support/readonly/ro.js';

const DEFAULT_LABEL = 'commandEnvVars';
const MANAGED_NAMES: ReadonlySet<string> = new Set(['PATH', 'TMPDIR']);
const NUL_BYTE = '\0';

/** Command environment resolver enforcing names, managed keys, and string values. */
export class ValidatedCommandEnvVarsResolver implements CommandEnvVarsResolver {
  private readonly defaultLabel: string = DEFAULT_LABEL;

  private readonly managedNames: ReadonlySet<string> = MANAGED_NAMES;

  private readonly nameValidator: Ro<EnvNameValidator>;

  private readonly nulByte: string = NUL_BYTE;

  public constructor(nameValidator: Ro<EnvNameValidator>) {
    this.nameValidator = nameValidator;
  }

  private static assertMap(raw: unknown, label: string): Record<string, unknown> {
    if (!ValidatedCommandEnvVarsResolver.isRecord(raw)) {
      throw new FsError(
        `${label} must be an object mapping environment variable names to string values.`,
        'invalid',
      );
    }
    return raw;
  }

  private static isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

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
