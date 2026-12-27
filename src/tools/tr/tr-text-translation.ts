import type { Ro } from '@/core/support/readonly/ro.js';
import type { TrInput } from './tr-input.js';

/** Translates or deletes characters in one tr input line. */
export interface TrTextTranslation {
  readonly translate: (
    text: string,
    source: readonly string[],
    replacement: readonly string[],
    options: Ro<TrInput>,
  ) => string;
}
