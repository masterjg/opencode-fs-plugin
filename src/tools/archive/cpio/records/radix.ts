import type { EIGHT } from '@/core/support/numbers/digits/eight.js';
import type { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';

/** Numeric radix accepted by legacy cpio header fields. */
export type Radix = typeof EIGHT | typeof SIXTEEN;
