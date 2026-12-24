import type { Ro } from './readonly.js';

/** Read-only record value used by schema and metadata guards. */
export type RawRecord = Ro<Record<string, unknown>>;

const isRecord = function isRecord(value: unknown): value is RawRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  return true;
};

/** Returns value as a record or throws the supplied TypeError message. */
export const requireRecord = function requireRecord(value: unknown, message: string): RawRecord {
  const record: unknown = value;
  if (isRecord(record)) {
    return record;
  }
  throw new TypeError(message);
};
