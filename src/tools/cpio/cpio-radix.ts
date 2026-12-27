import type { EIGHT } from '@/core/support/numbers/eight.js';
import type { SIXTEEN } from '@/core/support/numbers/sixteen.js';

/** Numeric radix accepted by legacy cpio header fields. */
export type CpioRadix = typeof EIGHT | typeof SIXTEEN;
