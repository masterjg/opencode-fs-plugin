import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Flag checker scanning selected keys for a true value. */
export class AnyTrueFlagChecker {
  private readonly enabled: boolean = Boolean(Digits.one);

  public anyTrue<T extends object>(flags: Ro<T>, keys: readonly (keyof T)[]): boolean {
    return keys.some((key: keyof T): boolean => {
      const entry: readonly [string, unknown] | undefined = Object.entries(flags)
        .find(([name]: readonly [string, unknown]): boolean => name === String(key));
      return typeof entry !== 'undefined' && entry[Digits.one] === this.enabled;
    });
  }
}
