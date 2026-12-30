import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/**
 * Reports abort state directly from an AbortSignal.
 */
export class IsAborted {
  private readonly keys: readonly [keyof AbortSignal] = ['aborted'];

  /**
   * Checks the aborted condition.
   *
   * @param signal The signal input.
   * @returns The resulting value.
   */
  public isAborted(signal: Ro<AbortSignal>): boolean {
    return signal[this.keys[SequenceIndexes.first]] === true;
  }
}
