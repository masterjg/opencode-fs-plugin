import type { FlagChecker } from './flag-checker.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Flag checker scanning selected keys for a true value. */
export class AnyTrueFlagChecker implements FlagChecker {
  private readonly enabled: boolean = Boolean(ONE);

  public anyTrue(flags: Ro<object>, keys: readonly string[]): boolean {
    return keys.some((key: string): boolean => Reflect.get(flags, key) === this.enabled);
  }
}
