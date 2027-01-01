import type { Ro } from '@/core/readonly/ro.js';

/**
 * Waits for an abort signal to fire.
 */
export class AbortPromise {
  /**
   * Handles the wait operation.
   *
   * @param signal The signal input.
   */
  public static async wait(signal: Ro<AbortSignal>): Promise<void> {
    const wait: Promise<void> = signal.aborted
      ? Promise.resolve()
      : new Promise<void>((resolve: () => void): void => {
        signal.addEventListener(
          'abort',
          (): void => resolve(),
          { once: true },
        );
      });
    await wait;
  }
}
