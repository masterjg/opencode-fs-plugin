import type { FlagChecker } from './flag-checker.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Flag checker scanning selected keys for a true value. */
export class AnyTrueFlagChecker implements FlagChecker {
  private readonly enabled: boolean = Boolean(ONE);

  public anyTrue<T extends object>(flags: Ro<T>, keys: readonly (keyof T)[]): boolean {
    return keys.some((key: keyof T): boolean => {
      const entry: readonly [string, unknown] | undefined = Object.entries(flags)
        .find(([name]: readonly [string, unknown]): boolean => name === String(key));
      return typeof entry !== 'undefined' && entry[ONE] === this.enabled;
    });
  }
}
