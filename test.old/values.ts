import { TWO, ZERO } from '../src/core/numbers.js';
import { NO_VALUE } from '../src/core/absent.js';
import type { ToolResult } from '../src/core/types.js';

/** Safe runtime conversions used by tests instead of unsafe type assertions. */

/** Checks whether a value is a non-array object. */
export const isRecord = function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

/** A runtime type predicate for one expected value kind. */
type TypeGuard<T> = (value: unknown) => value is T;

/** A callable of unknown inputs and output. */
type Callable = (...args: readonly unknown[]) => unknown;

/** A value guard bound to one expected kind label and default label. */
type Check<T> = (value: unknown, label?: string) => T;

/** Validates a value with an explicit guard and names the expected kind. */
const need = <T>(value: unknown, label: string, kind: string, guard: TypeGuard<T>): T => {
  if (!guard(value)) {
    throw new TypeError(`${label} is not ${kind}`);
  }
  return value;
};

const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number';
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isError = (value: unknown): value is Error => value instanceof Error;
const isArray = (value: unknown): value is unknown[] => Array.isArray(value);
const isFunction = (value: unknown): value is Callable => typeof value === 'function';

/** Builds a guard that reports a named expected kind on mismatch. */
const checker = function checker<T>(guard: TypeGuard<T>, kind: string): Check<T> {
  return (value: unknown, label: string = 'value'): T => need(
    value,
    label,
    kind,
    guard,
  );
};

/** Narrows an Error or throws with its default error label. */
export const errorOf: Check<Error> = (value: unknown, label: string = 'error'): Error => need(
  value,
  label,
  'an Error',
  isError,
);

export const booleanOf: Check<boolean> = checker(isBoolean, 'a boolean');
const numberOf = checker(isNumber, 'a number');
export const stringOf: Check<string> = checker(isString, 'a string');
export { numberOf };

/** Copies a value into an object record or throws a TypeError. */
export const recordOf = (value: unknown, label: string = 'value'): Record<string, unknown> => ({
  ...need(
    value,
    label,
    'an object',
    isRecord,
  ),
});

/** Builds a one-property object for arbitrary runtime string keys. */
export function withProperty<Key extends string, Value>(
  key: Key,
  value: Value,
): Readonly<Record<Key, Value>>;

/** Implementation for withProperty returning a plain record. */
export function withProperty<Value>(
  key: string,
  value: Value,
): Readonly<Record<string, Value>> {
  return { [key]: value };
}

/** Copies an array value or throws when it is not an array. */
export const arrayOf = (value: unknown, label: string = 'value'): unknown[] => [
  ...need(
    value,
    label,
    'an array',
    isArray,
  ),
];

/** Narrows a callable and wraps it to invoke with a neutral receiver. */
export const functionOf = (value: unknown, label: string = 'value'): Callable => {
  const callable: Callable = need(
    value,
    label,
    'a function',
    isFunction,
  );
  return (...args: readonly unknown[]): unknown => Reflect.apply(
    callable,
    NO_VALUE,
    [...args],
  );
};

/** Validates every entry of a string array. */
export const stringArrayOf = (value: unknown, label: string = 'value'): string[] => {
  const entries: unknown[] = arrayOf(value, label);
  return entries.map((entry: unknown): string => stringOf(entry, label));
};

/** Parses JSON text into an untrusted value. */
export const jsonOf = function jsonOf(text: string): unknown {
  return JSON.parse(text);
};

/** Parses JSON object text into a record. */
export const jsonRecordOf = function jsonRecordOf(text: string, label: string = 'JSON'): Record<string, unknown> {
  return recordOf(jsonOf(text), label);
};

const inExitRange = (value: number): boolean => value >= ZERO && value <= TWO;
const isExitCode = function isExitCode(value: number): value is NonNullable<ToolResult['exitCode']> {
  return Number.isInteger(value) && inExitRange(value);
};

/** Validates a tool exit code. */
const toolExitCodeOf = (value: unknown, label: string): NonNullable<ToolResult['exitCode']> => {
  const exitCode: number = numberOf(value, label);
  if (!isExitCode(exitCode)) {
    throw new RangeError(`${label} is not a tool exit code`);
  }
  return exitCode;
};

/** Copies a completed tool result into a validated result object. */
export const toolResultOf = function toolResultOf(value: unknown, label: string = 'result'): ToolResult {
  const record: Record<string, unknown> = recordOf(value, label);
  const metadata: Record<string, unknown> = recordOf(record.metadata, `${label}.metadata`);
  if (!Buffer.isBuffer(record.stdout)) {
    throw new TypeError(`${label}.stdout is not a Buffer`);
  }
  const result: {
    exitCode?: NonNullable<ToolResult['exitCode']>;
    metadata: Record<string, unknown>;
    stderr?: string;
    stdout: Buffer;
  } = { metadata, stdout: record.stdout };
  if (record.exitCode !== NO_VALUE) {
    result.exitCode = toolExitCodeOf(record.exitCode, `${label}.exitCode`);
  }
  if (record.stderr !== NO_VALUE) {
    result.stderr = stringOf(record.stderr, `${label}.stderr`);
  }
  return result;
};
