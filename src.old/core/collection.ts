import { FsError } from './errors.js';
import type { Ro } from './readonly.js';

export const mapValue = function mapValue<K, V>(map: Ro<ReadonlyMap<K, V>>, key: K, fallback: V): V {
  return map.get(key) ?? fallback;
};
export const arrayValue = function arrayValue<T>(items: readonly Ro<T>[], index: number, message: string): Ro<T> {
  const value: Ro<T> | undefined = items[index];
  if (typeof value === 'undefined') {
    throw new FsError(message, 'io');
  }
  return value;
};
export const iterationDone = function iterationDone(result: {
  readonly done?: boolean;
  readonly value: unknown;
}): result is { readonly done: true; readonly value: unknown } {
  return result.done ?? false;
};
