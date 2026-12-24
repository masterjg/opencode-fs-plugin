import { isRecord } from '../values.js';

export interface NamedRunRow {
  readonly name: string;
  readonly run: number;
  readonly timeout?: number;
  readonly title?: string;
}

/** Parses a base64-encoded JSON value from compact table text. */
export const parseBase64Json = (text: string): unknown => {
  const decoded: string = Buffer.from(text, 'base64').toString('utf8');
  const parsed: unknown = JSON.parse(decoded);
  return parsed;
};

/** Decodes one array of guarded rows from a base64 JSON payload. */
export const decodeArray = <T>(
  value: unknown,
  guard: (row: unknown) => row is T,
  label: string,
): T[] => {
  if (!Array.isArray(value)) {
    throw new TypeError(`${label} must be an array`);
  }
  const rows: unknown[] = value;
  if (!rows.every(guard)) {
    throw new TypeError(`invalid ${label} row`);
  }
  return rows.filter(guard);
};

/** Checks whether a value is absent or matches an expected primitive kind. */
export const optionalType = function optionalType(
  value: unknown,
  kind: 'number' | 'string',
): boolean {
  if (typeof value === 'undefined') {
    return true;
  }
  return kind === 'number' ? typeof value === 'number' : typeof value === 'string';
};

/** Returns a required indexed item or throws when the slot is empty. */
export const requireAt = <T>(items: readonly T[], index: number, label: string): T => {
  const item: T | undefined = items[index];
  if (typeof item === 'undefined') {
    throw new RangeError(label);
  }
  return item;
};

export const hasFieldsOfType = function hasFieldsOfType(
  record: Readonly<Record<string, unknown>>,
  expected: Readonly<Record<string, 'number' | 'string'>>,
): boolean {
  return Object.entries(expected).every(
    ([key, kind]: readonly [string, 'number' | 'string']): boolean => {
      const value: unknown = record[key];
      return kind === 'number' ? typeof value === 'number' : typeof value === 'string';
    },
  );
};

const isNamedRunRow = (value: unknown): value is NamedRunRow => {
  if (isRecord(value)) {
    return hasFieldsOfType(value, { name: 'string', run: 'number' })
      && optionalType(value.timeout, 'number')
      && optionalType(value.title, 'string');
  }
  return false;
};

/** Decodes a named run-row JSON table. */
export const decodeNamedRuns = (text: string, label: string): readonly NamedRunRow[] => decodeArray(
  parseBase64Json(text),
  isNamedRunRow,
  label,
);

/** Validates that a parsed value is a plain record. */
export const asRecord = (value: unknown, label: string): Readonly<Record<string, unknown>> => {
  if (!isRecord(value)) {
    throw new TypeError(`invalid ${label}`);
  }
  return value;
};
