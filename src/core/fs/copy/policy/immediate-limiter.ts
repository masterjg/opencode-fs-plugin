import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Limiter } from '../../../runtime/concurrency/limiter.js';

/** Limiter that runs each copy task immediately without queueing. */
export class ImmediateLimiter implements Limiter {
  private active: number = CollectionSizes.empty;

  public async run<T>(task: () => Promise<T>): Promise<T> {
    const previous: number = this.active;
    this.active = previous + CollectionSizes.single;
    try {
      return await task();
    } finally {
      this.active = previous;
    }
  }
}
