/**
 * Execution slot enforcing one bounded concurrency limit.
 */
export interface Limiter {
  run: <T>(task: () => Promise<T>) => Promise<T>;
}
