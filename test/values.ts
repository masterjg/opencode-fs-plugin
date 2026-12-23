import {
  magic0,
  magic1,
  magic2,
} from './magic-numbers.js';
import { NO_VALUE } from '../src/core/absent.js';
import type { ToolResult } from '../src/core/types.js';

/**
 * Safe runtime conversions used by tests instead of unsafe type assertions.
 *
 * @public
 */

/** A runtime type predicate for one expected value kind. */
type TypeGuard<T> = (value: unknown) => value is T;

/**
 * Checks whether a value is a non-array object.
 *
 * @param value - Value to inspect.
 * @returns True when the value is a record.
 */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Validates a value with an explicit guard and names the expected kind.
 *
 * @param value - Untrusted value.
 * @param label - Description used in the error message.
 * @param kind - Noun phrase appended to the error message.
 * @param guard - Predicate that must accept the value.
 * @returns The value narrowed to the guard type.
 */
const requireOf = <T>(value: unknown, label: string, kind: string, guard: TypeGuard<T>): T => {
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
const isFunction = (value: unknown): value is (...args: readonly unknown[]) => unknown => typeof value === 'function';

/**
 * Copies a value into an object record or throws a TypeError.
 *
 * @param value - Candidate record.
 * @param label - Description used in the thrown message.
 * @returns A shallow copy of the supplied record.
 */
export const recordOf = (value: unknown, label: string = 'value'): Record<string, unknown> => ({
  ...requireOf(
    value,
    label,
    'an object',
    isRecord,
  ),
});

/**
 * Copies an array value or throws when it is not an array.
 *
 * @param value - Candidate array.
 * @param label - Description used in the thrown message.
 * @returns A fresh copy of the array.
 */
export const arrayOf = (value: unknown, label: string = 'value'): unknown[] =>
  requireOf(
    value,
    label,
    'an array',
    isArray,
  ).map((entry: unknown): unknown => entry);

/**
 * Narrows a value to a string.
 *
 * @param value - Candidate string.
 * @param label - Error label.
 * @returns The string value.
 */
export const stringOf = function stringOf(value: unknown, label: string = 'value'): string {
  return requireOf(
    value,
    label,
    'a string',
    isString,
  );
};

/**
 * Narrows a value to a number, rejecting other types.
 *
 * @param value - Candidate number.
 * @param label - Label used in the thrown TypeError.
 * @returns The numeric value.
 */
export const numberOf = function numberOf(value: unknown, label: string = 'value'): number {
  return requireOf(
    value,
    label,
    'a number',
    isNumber,
  );
};

/** Narrows a boolean value. */
export const booleanOf = (value: unknown, label: string = 'value'): boolean => {
  const checked: boolean = requireOf(
    value,
    label,
    'a boolean',
    isBoolean,
  );
  return checked;
};

/** Narrows a callable and wraps it to invoke with a neutral receiver. */
export const functionOf = (value: unknown, label: string = 'value'): (...args: readonly unknown[]) => unknown => {
  const callable: (...args: readonly unknown[]) => unknown = requireOf(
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

/** Narrows an Error instance. */
export const errorOf = (value: unknown, label: string = 'error'): Error => requireOf(
  value,
  label,
  'an Error',
  isError,
);

/** Validates every entry of a string array. */
export const stringArrayOf = (value: unknown, label: string = 'value'): string[] => {
  const entries: unknown[] = arrayOf(value, label);
  return entries.map((entry: unknown): string => stringOf(entry, label));
};

/**
 * Parses JSON text into an untrusted value.
 *
 * @param text - JSON text.
 * @returns The parsed value.
 */
export const jsonOf = (text: string): unknown => {
  const parsed: unknown = JSON.parse(text);
  return parsed;
};

/**
 * Parses JSON object text into a record.
 *
 * @param text - JSON text.
 * @param label - Description used in error messages.
 * @returns The parsed record.
 */
export const jsonRecordOf = (text: string, label: string = 'JSON'): Record<string, unknown> =>
  recordOf(jsonOf(text), label);

const EXIT_CODES: readonly number[] = [
  magic0,
  magic1,
  magic2,
];
const isExitCode = (value: number): value is NonNullable<ToolResult['exitCode']> => EXIT_CODES.includes(value);

/**
 * Validates a tool exit code.
 *
 * @param value - Exit code value.
 * @param label - Description used in error messages.
 * @returns The validated exit code.
 */
const toolExitCodeOf = (value: unknown, label: string): NonNullable<ToolResult['exitCode']> => {
  const exitCode: number = numberOf(value, label);
  if (!isExitCode(exitCode)) {
    throw new RangeError(`${label} is not a tool exit code`);
  }
  return exitCode;
};

/** Copies a completed tool result into a validated result object. */
export const toolResultOf = (value: unknown, label: string = 'result'): ToolResult => {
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
