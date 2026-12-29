import type { Ro } from '@/core/support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

/** Reports abort state directly from an AbortSignal. */
export class IsAborted {
  private readonly keys: readonly [keyof AbortSignal] = ['aborted'];

  public isAborted(signal: Ro<AbortSignal>): boolean {
    return signal[this.keys[SequenceIndexes.first]] === true;
  }
}
