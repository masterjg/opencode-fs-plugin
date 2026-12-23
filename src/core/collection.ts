import type { DeepReadonly } from './readonly.js';
import { FsError } from './errors.js';

/**
 * Reads a map entry with an explicit fallback.
 * @param map - Lookup map.
 * @param key - Entry key.
 * @param fallback - Value returned when the entry is absent.
 * @returns The stored value or the fallback.
 */
export const mapValue = function mapValue<K, V>(map: DeepReadonly<ReadonlyMap<K, V>>, key: K, fallback: V): V {
  return map.get(key) ?? fallback;
};

/**
 * Reads an array entry or throws when the index is missing.
 * @param items - Source array.
 * @param index - Zero-based index.
 * @param message - Error message used for a missing entry.
 * @returns The array value.
 */
export const arrayValue = function arrayValue<T>(
  items: readonly DeepReadonly<T>[],
  index: number,
  message: string,
): DeepReadonly<T> {
  const value: DeepReadonly<T> | undefined = items[index];
  if (typeof value === 'undefined') {
    throw new FsError(message, 'io');
  }
  return value;
};

/**
 * Reports whether an iterator result marks the end of iteration.
 * @param result - Result returned by an iterator's next method.
 * @returns True when the iterator is done.
 */
export const iterationDone = function iterationDone(result: {
  readonly done?: boolean;
  readonly value: unknown;
}): result is { readonly done: true; readonly value: unknown } {
  return result.done ?? false;
};
