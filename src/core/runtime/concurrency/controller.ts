import type { Limiter } from '@/core/runtime/concurrency/limiter.js';
import type { ParallelMapRequest } from '@/core/runtime/concurrency/parallel-map-request.js';

/**
 * Bounded parallel and sequential task execution for one configured concurrency limit.
 */
export interface Controller {
  readonly createLimiter: () => Limiter;
  readonly eachSequential: <T>(
    items: readonly T[],
    visitor: (item: T, index: number) => Promise<void>,
  ) => Promise<void>;
  readonly limit: number;
  readonly map: <T, R>(request: ParallelMapRequest<T, R>) => Promise<R[]>;
}
