import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Limiter } from '@/core/runtime/concurrency/limiter.js';

/**
 * Limiter that runs each copy task immediately without queueing.
 */
export class ImmediateLimiter implements Limiter {
  private active: number = CollectionSizes.empty;

  /**
   * Runs the configured value.
   *
   * @param task The task input.
   * @returns The resulting value.
   */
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
