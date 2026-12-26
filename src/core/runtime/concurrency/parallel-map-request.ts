import type { Ro } from '../../support/readonly/ro.js';

/** Request for one bounded parallel map operation. */
export interface ParallelMapRequest<T, R> {
  readonly items: readonly T[];
  readonly mapper: (item: T, index: number) => Promise<R>;
  readonly signal?: Ro<AbortSignal>;
}
