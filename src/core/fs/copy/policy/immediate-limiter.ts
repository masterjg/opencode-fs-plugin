import type { Limiter } from '../../../runtime/concurrency/limiter.js';
import { ONE } from '../../../support/numbers/digits/one.js';
import { ZERO } from '../../../support/numbers/digits/zero.js';

/** Limiter that runs each copy task immediately without queueing. */
export class ImmediateLimiter implements Limiter {
  private active: number = ZERO;

  public async run<T>(task: () => Promise<T>): Promise<T> {
    const previous: number = this.active;
    this.active = previous + ONE;
    try {
      return await task();
    } finally {
      this.active = previous;
    }
  }
}
