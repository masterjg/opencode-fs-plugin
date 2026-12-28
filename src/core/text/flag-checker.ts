import type { Ro } from '@/core/support/readonly/ro.js';

/** Checks whether any named flag on an input is enabled. */
export interface FlagChecker {
  readonly anyTrue: <T extends object>(flags: Ro<T>, keys: readonly (keyof T)[]) => boolean;
}
