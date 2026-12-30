/**
 * Yields supplied values asynchronously in order.
 *
 * @param values The values input.
 * @yields The generated value.
 */
export const chunkStream = async function *chunkStream<T>(values: readonly T[]): AsyncGenerator<T> {
  await Promise.resolve();
  for (const value of values) {
    yield value;
  }
};
