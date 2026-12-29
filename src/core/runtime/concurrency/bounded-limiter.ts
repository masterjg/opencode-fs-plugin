import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { Limiter } from './limiter.js';

/** FIFO limiter allowing at most a fixed number of concurrent tasks. */
export class BoundedLimiter implements Limiter {
  private active: number = Digits.zero;

  private readonly limit: number;

  private readonly queue: (() => void)[] = [];

  public constructor(limit: number) {
    BoundedLimiter.assertLimit(limit);
    this.limit = limit;
  }

  public static assertLimit(limit: number): void {
    if (!Number.isInteger(limit) || limit < Digits.one) {
      throw new FsError('parallel limit must be a positive integer.', 'invalid');
    }
  }

  public async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active < this.limit) {
      this.active += Digits.one;
    } else {
      await new Promise<void>((resolve: () => void): void => {
        this.queue.push(resolve);
      });
    }
    try {
      return await task();
    } finally {
      this.release();
    }
  }

  private release(): void {
    const next: (() => void) | undefined = this.queue.shift();
    if (typeof next === 'undefined') {
      this.active -= Digits.one;
    } else {
      next();
    }
  }
}
