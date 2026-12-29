import type { Ro } from '@/core/support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

const ENABLED_FLAG_VALUE: boolean = true;

/** Flag checker scanning selected keys for a true value. */
export class AnyTrueFlagChecker {
  private readonly enabledValue: boolean = ENABLED_FLAG_VALUE;

  public anyTrue<T extends object>(flags: Ro<T>, keys: readonly (keyof T)[]): boolean {
    return keys.some((key: keyof T): boolean => {
      const entry: readonly [string, unknown] | undefined = Object.entries(flags)
        .find(([name]: readonly [string, unknown]): boolean => name === String(key));
      return typeof entry !== 'undefined' && entry[SequenceIndexes.next] === this.enabledValue;
    });
  }
}
