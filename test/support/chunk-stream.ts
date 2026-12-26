/** Yields supplied values asynchronously in order. */
export const chunkStream = async function *chunkStream<T>(values: readonly T[]): AsyncGenerator<T> {
  await Promise.resolve();
  for (const value of values) {
    yield value;
  }
};
