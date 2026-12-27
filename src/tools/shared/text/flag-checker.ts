import type { Ro } from '@/core/support/readonly/ro.js';

/** Checks whether any selected boolean-like flags are enabled. */
export interface FlagChecker {
  readonly anyTrue: (flags: Ro<object>, keys: readonly string[]) => boolean;
}
