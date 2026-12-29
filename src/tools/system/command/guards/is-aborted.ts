import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Reports abort state directly from an AbortSignal. */
export class IsAborted {
  private readonly keys: readonly [keyof AbortSignal] = ['aborted'];

  public isAborted(signal: Ro<AbortSignal>): boolean {
    return signal[this.keys[Digits.zero]] === true;
  }
}
