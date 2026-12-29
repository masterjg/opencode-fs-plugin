import type { Digits } from '@/core/support/numbers/digits.js';
import type { Values } from '@/core/support/numbers/values.js';

/** Numeric radix accepted by legacy cpio header fields. */
export type Radix = typeof Digits.eight | typeof Values.sixteen;
