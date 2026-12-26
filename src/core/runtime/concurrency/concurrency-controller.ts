import type { Limiter } from './limiter.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Bounded parallel and sequential task execution for one configured concurrency limit. */
export interface ConcurrencyController {
  readonly createLimiter: () => Limiter;
  readonly eachSequential: <T>(
    items: readonly T[],
    visitor: (item: T, index: number) => Promise<void>,
  ) => Promise<void>;
  readonly limit: number;
  readonly map: <T, R>(
    items: readonly T[],
    mapper: (item: T, index: number) => Promise<R>,
    signal?: Ro<AbortSignal>,
  ) => Promise<R[]>;
}
