import type { AbortDetector } from './abort-detector.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Reports abort state directly from an AbortSignal. */
export class IsAborted implements AbortDetector {
  private readonly keys: readonly [keyof AbortSignal] = ['aborted'];

  public isAborted(signal: Ro<AbortSignal>): boolean {
    return signal[this.keys[ZERO]] === true;
  }
}
