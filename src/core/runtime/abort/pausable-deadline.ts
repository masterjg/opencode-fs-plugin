import { AbortPromise } from '@/core/runtime/abort/abort-promise.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { PendingAsks } from '@/core/contracts/pending-asks.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const INITIAL_START_MS = CollectionSizes.empty;

/**
 * Wall-clock budget that pauses while permission asks are pending and
 * resumes with the remaining time once the last ask settles. The signal
 * aborts only when the budget expires outside an ask.
 */
export class PausableDeadline {
  private readonly clock: Ro<Runtime>;

  private readonly controller: AbortController = new AbortController();

  private remainingMs: number;

  private startedAt: number = INITIAL_START_MS;

  private timer: NodeJS.Timeout | undefined;

  private unsubscribe: (() => void) | undefined;

  /**
   * Creates the pausable deadline instance.
   *
   * @param runtime The runtime input.
   * @param budgetMs The budget ms input.
   * @param asks The asks input.
   */
  public constructor(runtime: Ro<Runtime>, budgetMs: number, asks?: Ro<PendingAsks>) {
    this.clock = runtime;
    this.remainingMs = budgetMs;
    this.unsubscribe = asks?.subscribe((asking: boolean): void => {
      if (asking) {
        this.pause();
      } else {
        this.resume();
      }
    });
    if (typeof asks === 'undefined' || !asks.asking) {
      this.resume();
    }
  }

  /**
   * Gets the signal value.
   *
   * @returns The resulting value.
   */
  public get signal(): AbortSignal {
    return this.controller.signal;
  }

  /**
   * Releases the timer and the ask subscription.
   */
  public dispose(): void {
    this.clearTimer();
    this.unsubscribe?.();
    this.unsubscribe = NO_VALUE;
  }

  /**
   * Races one output promise against expiry, invoking the expiry callback
   * (child kill) when the budget runs out mid-ask-free runtime.
   *
   * @param output The output input.
   * @param onExpire The on expire input.
   * @returns The resulting value.
   */
  public async settle<T>(output: Promise<T>, onExpire: () => void): Promise<T | undefined> {
    const expired: Promise<undefined> = AbortPromise.wait(this.controller.signal).then(
      (): undefined => NO_VALUE,
    );
    const first: T | undefined = await Promise.race([
      output,
      expired,
    ]);
    if (typeof first !== 'undefined') {
      return first;
    }
    onExpire();
    return NO_VALUE;
  }

  /**
   * Handles the clear timer operation.
   */
  private clearTimer(): void {
    this.clock.clearTimeout(this.timer);
    this.timer = NO_VALUE;
  }

  /**
   * Handles the expire operation.
   */
  private expire(): void {
    this.timer = NO_VALUE;
    this.controller.abort();
  }

  /**
   * Handles the pause operation.
   */
  private pause(): void {
    if (typeof this.timer === 'undefined') {
      return;
    }
    this.remainingMs -= this.clock.now() - this.startedAt;
    this.clearTimer();
  }

  /**
   * Handles the resume operation.
   */
  private resume(): void {
    if (this.controller.signal.aborted) {
      return;
    }
    this.startedAt = this.clock.now();
    this.timer = this.clock.setTimeout((): void => {
      this.expire();
    }, this.remainingMs);
  }
}
