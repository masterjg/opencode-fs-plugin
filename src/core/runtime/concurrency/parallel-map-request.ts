import type { Ro } from '@/core/readonly/ro.js';

/**
 * Request for one bounded parallel map operation.
 */
export interface ParallelMapRequest<T, R> {
  readonly items: readonly T[];
  readonly mapper: (item: T, index: number) => Promise<R>;
  readonly signal?: Ro<AbortSignal>;
}
