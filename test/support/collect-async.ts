import type { Ro } from '../../src/core/support/readonly/ro.js';

/** Collects all values from an async iterable into an array. */
export const collectAsync = async function collectAsync<T>(source: Ro<AsyncIterable<T>>): Promise<T[]> {
  const values: T[] = [];
  for await (const value of source) {
    values.push(value);
  }
  return values;
};
