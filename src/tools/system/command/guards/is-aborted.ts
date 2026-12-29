
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

/** Reports abort state directly from an AbortSignal. */
export class IsAborted {
  private readonly keys: readonly [keyof AbortSignal] = ['aborted'];

  public isAborted(signal: Ro<AbortSignal>): boolean {
    return signal[this.keys[ZERO]] === true;
  }
}
