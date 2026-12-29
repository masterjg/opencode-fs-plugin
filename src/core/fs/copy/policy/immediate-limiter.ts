import { Digits } from '@/core/support/numbers/digits.js';
import type { Limiter } from '../../../runtime/concurrency/limiter.js';

/** Limiter that runs each copy task immediately without queueing. */
export class ImmediateLimiter implements Limiter {
  private active: number = Digits.zero;

  public async run<T>(task: () => Promise<T>): Promise<T> {
    const previous: number = this.active;
    this.active = previous + Digits.one;
    try {
      return await task();
    } finally {
      this.active = previous;
    }
  }
}
