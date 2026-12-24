import { FsError } from './errors.js';
export const ENV_NAME: RegExp = /^[A-Za-z_][A-Za-z0-9_]*$/u;
const MANAGED_ENV_NAMES: ReadonlySet<string> = new Set(['PATH', 'TMPDIR']);
const DEFAULT_ENV_LABEL: string = 'commandEnvVars';
const isRecord = function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};
const assertEnvMap = function assertEnvMap(raw: unknown, label: string): Record<string, unknown> {
  if (!isRecord(raw)) {
    throw new FsError(`${label} must be an object mapping environment variable names to string values.`, 'invalid');
  }
  return raw;
};
const assertEnvEntry = function assertEnvEntry(name: string, value: unknown, label: string): string {
  if (!ENV_NAME.test(name)) {
    throw new FsError(`${label} contains an invalid environment variable name.`, 'invalid');
  }
  if (MANAGED_ENV_NAMES.has(name)) {
    throw new FsError(`${label} cannot set ${name}; the plugin manages it.`, 'invalid');
  }
  if (typeof value !== 'string') {
    throw new FsError(`${label}.${name} must be a string.`, 'invalid');
  }
  if (value.includes('\0')) {
    throw new FsError(`${label}.${name} must not contain NUL bytes.`, 'invalid');
  }
  return value;
};
export const resolveCommandEnvVars = function resolveCommandEnvVars(
  raw: Extract<unknown, unknown>,
  label: string = DEFAULT_ENV_LABEL,
): Record<string, string> {
  if (typeof raw === 'undefined') {
    return {};
  }
  const entries: [string, string][] = [];
  const rawEntries: [string, unknown][] = Object.entries(assertEnvMap(raw, label));
  for (const [name, value] of rawEntries) {
    entries.push([name, assertEnvEntry(
      name,
      value,
      label,
    )]);
  }
  return Object.fromEntries(entries);
};
