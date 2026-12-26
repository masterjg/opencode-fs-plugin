import type { Limiter } from './limiter.js';

/** Bounded parallel and sequential task execution for one configured concurrency limit. */
export interface ConcurrencyController {
  readonly limit: number;
  createLimiter(): Limiter;
  eachSequential<T>(items: readonly T[], visitor: (item: T, index: number) => Promise<void>): Promise<void>;
  map<T, R>(items: readonly T[], mapper: (item: T, index: number) => Promise<R>, signal?: AbortSignal): Promise<R[]>;
}
