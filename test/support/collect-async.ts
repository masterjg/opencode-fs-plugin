import type { Ro } from '@/core/readonly/ro.js';

/**
 * Collects all values from an async iterable into an array.
 *
 * @param source The source input.
 * @returns The resulting value.
 */
export const collectAsync = async function collectAsync<T>(source: Ro<AsyncIterable<T>>): Promise<T[]> {
  const values: T[] = [];
  for await (const value of source) {
    values.push(value);
  }
  return values;
};
